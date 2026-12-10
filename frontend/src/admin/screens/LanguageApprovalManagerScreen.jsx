import React, { useState, useEffect, useCallback } from 'react';
import { Globe, Clock, CheckCircle2 } from 'lucide-react';
import { apiUrl } from '../../config/api';
import { getRealAuthToken } from '../../context/RealAuthContext';

const getAuthHeaders = () => {
  const token = getRealAuthToken() || sessionStorage.getItem('globalhealth_auth_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export default function LanguageApprovalManagerScreen({ showToast }) {
  const [docs, setDocs] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submittingKey, setSubmittingKey] = useState(null);

  const loadDocuments = useCallback(() => {
    setLoading(true);
    setError('');
    fetch(apiUrl('/api/documents'), { headers: getAuthHeaders() })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => setDocs(Array.isArray(data?.documents) ? data.documents : []))
      .catch((err) => setError(err.message || 'Unable to load documents.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleLanguageAction = async (docId, language, action) => {
    let reason = '';
    if (action === 'reject') {
      reason = window.prompt(`Enter rejection reason for ${language.toUpperCase()}:`) || '';
      if (!reason.trim()) {
        setError('Rejection reason is required.');
        return;
      }
    }
    if (!window.confirm(`Confirm ${action} for ${language.toUpperCase()} on this document?`)) {
      return;
    }

    const key = `${docId}-${language}`;
    setSubmittingKey(key);
    setError('');
    try {
      const res = await fetch(apiUrl(`/api/documents/${docId}/language-approval`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ language, action, reason: reason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Failed (${res.status})`);
      }
      if (showToast) showToast(`${language.toUpperCase()} ${action}d successfully.`);
      loadDocuments();
    } catch (err) {
      setError(err.message || 'Unable to update language approval.');
    } finally {
      setSubmittingKey(null);
    }
  };

  const filtered = docs.filter((d) => (filter === 'pending' ? d.approval_status !== 'approved' : true));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <Globe className="w-5 h-5 text-[#059669]" />
            Language Approval Manager (EN / HI / MR / GU / BN / AR)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Tracks per-language clinical approval status. Translations remain pending until native-speaker medical review is recorded.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${filter === 'all' ? 'bg-[#059669] text-white' : 'text-slate-600'}`}
          >
            All ({docs.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('pending')}
            className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${filter === 'pending' ? 'bg-[#059669] text-white' : 'text-slate-600'}`}
          >
            Pending Review
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-6 text-xs text-slate-500">Loading documents...</div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">No documents match this filter.</div>
          ) : (
            filtered.map((doc) => (
              <div key={doc.id} className="p-4 flex flex-col gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-black text-slate-900">{doc.title || doc.file_name || doc.id}</div>
                  <div className="text-[11px] text-slate-500">
                    Content ID: {doc.content_id || 'Pending assignment'} · Version: {doc.content_version || '1.0'} · Reviewer: {doc.reviewer_name || 'Unassigned'}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {[
                    { code: 'en', label: 'EN', approved: Boolean(doc.en_approved) },
                    { code: 'hi', label: 'HI', approved: Boolean(doc.hi_approved) },
                    { code: 'mr', label: 'MR', approved: Boolean(doc.mr_approved) },
                    { code: 'gu', label: 'GU', approved: Boolean(doc.gu_approved) },
                    { code: 'bn', label: 'BN', approved: Boolean(doc.bn_approved) },
                    { code: 'ar', label: 'AR', approved: Boolean(doc.ar_approved) },
                  ].map((lang) => {
                    const busy = submittingKey === `${doc.id}-${lang.code}`;
                    return (
                      <div key={lang.code} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-slate-200 bg-slate-50">
                        <span className={`inline-flex items-center gap-1 text-[10px] font-bold ${lang.approved ? 'text-emerald-800' : 'text-amber-800'}`}>
                          {lang.approved ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {lang.label}: {lang.approved ? 'Approved' : 'Review pending'}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleLanguageAction(doc.id, lang.code, 'approve')}
                          className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#059669] text-white hover:bg-[#047857] cursor-pointer disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleLanguageAction(doc.id, lang.code, 'reject')}
                          className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-600 text-white hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
