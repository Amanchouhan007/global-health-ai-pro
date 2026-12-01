import express from 'express';
import { getAiConfig, updateAiConfig } from '../services/aiConfigService.js';
import { requireAdminAccess } from '../middleware/realAuthMiddleware.js';
import { getAiCredentials } from '../services/openaiService.js';
import { getEmbeddingConfig } from '../services/embeddingService.js';
import { isPersistentStorageConfigured } from '../services/storageService.js';
import { getKnowledgeBaseStats } from '../services/documentStore.js';
import { pool } from '../config/db.js';

const router = express.Router();

router.use(requireAdminAccess);

/**
 * GET /api/config
 */
router.get('/', async (req, res) => {
  try {
    const config = await getAiConfig();
    return res.json({ success: true, config });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/config
 */
router.post('/', async (req, res) => {
  try {
    await updateAiConfig(req.body);
    const updated = await getAiConfig();
    return res.json({ success: true, message: 'AI configuration updated.', config: updated });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/config/telemetry
 * Returns real measured backend AI, storage, OCR, and knowledge base telemetry.
 */
router.get('/telemetry', async (req, res) => {
  try {
    const creds = getAiCredentials();
    const dbConfig = await getAiConfig();
    const embeddingCfg = getEmbeddingConfig();
    const kbStats = await getKnowledgeBaseStats();
    const [recentLogs] = await pool.query(
      'SELECT id, module, model, status, tokens_used, created_at FROM ai_logs ORDER BY created_at DESC LIMIT 10'
    ).catch(() => [[]]);

    return res.json({
      success: true,
      telemetry: {
        provider: creds?.provider || 'Not Configured',
        model: creds?.defaultModel || dbConfig?.model || 'Not Configured',
        temperature: process.env.KIMI_TEMPERATURE !== undefined
          ? parseFloat(process.env.KIMI_TEMPERATURE)
          : (parseFloat(dbConfig?.temperature) || 0.2),
        embeddingConfigured: embeddingCfg.configured,
        embeddingModel: embeddingCfg.configured ? embeddingCfg.model : null,
        ocrConfigured: Boolean((process.env.OCR_API_URL || '').trim()),
        persistentStorageConfigured: isPersistentStorageConfigured(),
        kbStats,
        recentLogs,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/config/logs
 */
router.get('/logs', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM ai_logs ORDER BY created_at DESC LIMIT 50');
    return res.json({ success: true, logs: rows });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
