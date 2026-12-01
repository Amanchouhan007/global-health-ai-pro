import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import mammoth from 'mammoth';
import { extractTextFromPDF, extractTextWithOcrIfNeeded, chunkTextWithPages } from '../services/pdfService.js';
import {
  saveDocument,
  getAllDocuments,
  updateDocumentApproval,
  reprocessDocument,
  updateDocumentMetadata,
  deleteDocumentById,
  getDocumentChunksAndCards,
  getDocumentFileLocation,
  VALID_APPROVAL_STATUSES,
} from '../services/documentStore.js';
import { storeOriginalFile, readStoredFile } from '../services/storageService.js';
import { requireAdminAccess } from '../middleware/realAuthMiddleware.js';

const router = express.Router();

router.use(requireAdminAccess);

// Ensure upload directory exists
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, `${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB cap
  fileFilter: (req, file, cb) => {
    const allowed = ['.pdf', '.txt', '.docx', '.md'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext) || file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only .pdf, .docx, .txt, and .md files are allowed.'));
    }
  },
});

/**
 * POST /api/documents/upload
 * Uploads document, extracts text using pdf-parse, chunks it, and saves to global_db
 */
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded.' });
    }

    const {
      title = req.file.originalname,
      category = 'General Health',
      sourceType = 'PDF Document',
      language = 'EN',
    } = req.body;

    const filePath = req.file.path;
    const fileName = req.file.originalname;
    const fileSizeMB = (req.file.size / (1024 * 1024)).toFixed(2) + ' MB';
    const docId = 'doc-' + Date.now();

    let extractedText = '';
    let extractedPages = [];
    const ext = path.extname(fileName).toLowerCase();

    if (ext === '.pdf') {
      const pdfData = await extractTextFromPDF(filePath);
      const ocrChecked = await extractTextWithOcrIfNeeded(filePath, pdfData);
      if (ocrChecked.ocrError) {
        await saveDocument({
          id: docId,
          title,
          category,
          sourceType,
          fileName,
          filePath,
          fileSize: fileSizeMB,
          extractedText: '',
          pages: [],
          chunksCount: 0,
          ingestionStatus: 'parsing_failed',
          ingestionError: ocrChecked.ocrError,
        }).catch(() => {});
        return res.status(422).json({
          success: false,
          error: ocrChecked.ocrError,
        });
      }
      extractedText = ocrChecked.text;
      extractedPages = ocrChecked.pages || [];
    } else if (ext === '.docx') {
      const docxResult = await mammoth.extractRawText({ path: filePath });
      extractedText = docxResult.value || '';
    } else if (ext === '.txt' || ext === '.md') {
      extractedText = fs.readFileSync(filePath, 'utf-8');
    } else {
      return res.status(400).json({
        success: false,
        error: `Unsupported document format "${ext}".`,
      });
    }

    if (!extractedText.trim() || extractedText.trim().startsWith('[Uploaded document:')) {
      await saveDocument({
        id: docId,
        title,
        category,
        sourceType,
        fileName,
        filePath,
        fileSize: fileSizeMB,
        extractedText: '',
        pages: [],
        chunksCount: 0,
        ingestionStatus: 'parsing_failed',
        ingestionError: 'Could not extract selectable text from document.',
      }).catch(() => {});
      return res.status(400).json({
        success: false,
        error: 'Could not extract text from document. Ensure PDF contains selectable text or configure OCR.',
      });
    }

    const chunks = chunkTextWithPages(extractedPages, extractedText);
    const storedFile = await storeOriginalFile({
      documentId: docId,
      originalFileName: fileName,
      localFilePath: filePath,
      mimeType: req.file.mimetype,
    });

    const saveResult = await saveDocument({
      id: docId,
      title,
      category,
      sourceType,
      fileName,
      filePath,
      fileSize: fileSizeMB,
      extractedText,
      pages: extractedPages,
      chunksCount: chunks.length,
      ingestionStatus: 'extracted',
      storageProvider: storedFile.provider,
      storageKey: storedFile.storageKey,
      language,
    });

    console.log(`[Document Route] Extracted "${title}" (${docId}) as pending_review; chunks stored: ${saveResult.chunksStored}.`);

    return res.json({
      success: true,
      message: 'Document extracted and saved as pending_review (awaiting clinical approval).',
      document: {
        id: docId,
        title,
        category,
        sourceType,
        fileName,
        fileSize: fileSizeMB,
        pageCount: extractedPages.length || null,
        chunksCount: saveResult.chunksStored || chunks.length,
        cardsDetected: saveResult.cardsDetected,
        isDuplicateContent: saveResult.isDuplicateContent,
        storagePersistent: storedFile.persistent,
        approvalStatus: 'pending_review',
        ingestionStatus: 'extracted',
        extractedTextSample: extractedText.substring(0, 400),
      },
    });
  } catch (error) {
    console.error('[Document Route] Upload error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to process document upload.',
    });
  }
});

/**
 * PATCH /api/documents/:id/approval
 * Approve, reject, archive, or reset a document's approval_status
 */
router.patch('/:id/approval', async (req, res) => {
  try {
    const { id } = req.params;
    const { approval_status: newStatus, reason = null } = req.body || {};

    if (!VALID_APPROVAL_STATUSES.includes(newStatus)) {
      return res.status(400).json({
        success: false,
        error: `Invalid approval_status. Allowed: ${VALID_APPROVAL_STATUSES.join(', ')}`,
      });
    }

    const updated = await updateDocumentApproval({
      id,
      newStatus,
      changedBy: req.realUser?.email || 'admin',
      reason,
    });

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Document not found.' });
    }

    return res.json({ success: true, document: updated });
  } catch (error) {
    return res.status(400).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/documents/:id/reprocess
 * Explicit admin-controlled reprocessing of extracted text into normalized chunks/cards.
 */
router.post('/:id/reprocess', async (req, res) => {
  try {
    const { id } = req.params;
    const allowApprovedOverwrite = Boolean(req.body?.allowApprovedOverwrite);
    const result = await reprocessDocument({
      id,
      changedBy: req.realUser?.email || 'admin',
      allowApprovedOverwrite,
    });
    if (!result) {
      return res.status(404).json({ success: false, error: 'Document not found.' });
    }
    return res.json({ success: true, document: result });
  } catch (error) {
    return res.status(400).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/documents/:id/reindex (alias for explicit reprocess)
 */
router.post('/:id/reindex', async (req, res) => {
  try {
    const result = await reprocessDocument({
      id: req.params.id,
      changedBy: req.realUser?.email || 'admin',
      allowApprovedOverwrite: Boolean(req.body?.allowApprovedOverwrite),
    });
    if (!result) {
      return res.status(404).json({ success: false, error: 'Document not found.' });
    }
    return res.json({ success: true, document: result });
  } catch (error) {
    return res.status(400).json({ success: false, error: error.message });
  }
});

/**
 * PATCH /api/documents/:id
 * Update editable metadata (title, category, source_type)
 */
router.patch('/:id', async (req, res) => {
  try {
    const updated = await updateDocumentMetadata(req.params.id, {
      title: req.body?.title,
      category: req.body?.category,
      sourceType: req.body?.sourceType ?? req.body?.source_type,
    });
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Document not found.' });
    }
    return res.json({ success: true, document: updated });
  } catch (error) {
    return res.status(400).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/documents/:id
 * Safely delete a document and its child RAG records
 */
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await deleteDocumentById(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Document not found.' });
    }
    return res.json({ success: true, deletedId: req.params.id });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/documents/:id/chunks
 * Retrieve parsed chunks and clinical cards for reviewer inspection
 */
router.get('/:id/chunks', async (req, res) => {
  try {
    const data = await getDocumentChunksAndCards(req.params.id);
    return res.json({ success: true, ...data });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/documents/:id/file
 * Retrieve original uploaded file from persistent or local storage
 */
router.get('/:id/file', async (req, res) => {
  try {
    const loc = await getDocumentFileLocation(req.params.id);
    if (!loc) {
      return res.status(404).json({ success: false, error: 'Document not found.' });
    }
    const stored = await readStoredFile({
      storageProvider: loc.storage_provider || 'local-ephemeral',
      storageKey: loc.storage_key || loc.file_path,
    });
    if (!stored) {
      return res.status(404).json({
        success: false,
        error: 'Original file is unavailable (ephemeral container storage or persistent storage not configured).',
      });
    }
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(loc.file_name || 'document')}"`);
    return res.send(stored.buffer);
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/documents
 * List all documents indexed in global_db
 */
router.get('/', async (req, res) => {
  try {
    const docs = await getAllDocuments();
    return res.json({ success: true, count: docs.length, documents: docs });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
