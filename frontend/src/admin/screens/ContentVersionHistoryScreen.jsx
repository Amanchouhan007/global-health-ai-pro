import React, { useState, useEffect } from 'react';
import { History, Search, RotateCcw } from 'lucide-react';
import { apiUrl } from '../../config/api';
import { getRealAuthToken } from '../../context/RealAuthContext';

const getAuthHeaders = () => {
  const token = getRealAuthToken() || sessionStorage.getItem('globalhealth_auth_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export default function ContentVersionHistoryScreen({ showToast }) {
  const [docs, setDocs] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedDocId, setSelectedDocId] = useState(null);
  const [versions, setVersions] = useState([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(apiUrl('/api/documents'), { headers: getAuthHeaders() })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        if (!active) return;
        setDocs(Array.isArray(data?.documents) ? data.documents : []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load documents.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadVersions = async (docId) => {
    setSelectedDocId(docId);
    setVersionsLoading(true);
    setError('');
    try {
      const res = await fetch(apiUrl(`/api/documents/${docId}/versions`), { headers: getAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setVersions(Array.isArray(data?.versions) ? data.versions : []);
    } catch (err) {
      setError(err.message || 'Unable to load version history.');
      setVersions([]);
    } finally {
      setVersionsLoading(false);
    }
  };

  const handleRollback = async (docId, targetVersionId, versionNumber) => {
    if (!window.confirm(`Rollback document to version ${versionNumber}? Language approvals will be reset.`)) {
      return;
    }
    setRollingBack(true);
    setError('');
    try {
      const res = await fetch(apiUrl(`/api/documents/${docId}/rollback`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ targetVersionId, confirm: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Rollback failed (${res.status})`);
      if (showToast) showToast(`Rolled back to ${data.versionNumber}. Approvals reset.`);
      await loadVersions(docId);
    } catch (err) {
      setError(err.message || 'Rollback failed.');
    } finally {
      setRollingBack(false);
    }
  };

  const filtered = docs.filter(
    (d) =>
      (d.title || '').toLowerCase().includes(search.toLowerCase()) ||
      (d.content_id || '').toLowerCase().includes(search.toLowerCase()) ||
      (d.id || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <History className="w-5 h-5 text-[#059669]" />
            Content Version History &amp; Rollback
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Select a document to inspect immutable versions and perform authorized rollback.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title or Content ID..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
          />
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-6 text-xs text-slate-500">Loading content versions...</div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">No matching documents found.</div>
          ) : (
            filtered.map((doc) => (
              <div key={doc.id} className="p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-black text-slate-900">{doc.title || doc.file_name || doc.id}</div>
                    <div className="text-[11px] text-slate-500">
                      Content ID: {doc.content_id || 'Pending assignment'} · Version: {doc.content_version || '1.0'} · Status: {doc.approval_status || 'pending_review'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Reviewer: {doc.reviewer_name || 'Unassigned'} · Last Reviewed: {doc.last_reviewed_at || 'Review pending'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadVersions(doc.id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 self-start sm:self-auto cursor-pointer"
                  >
                    View Versions
                  </button>
                </div>

                {selectedDocId === doc.id && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    {versionsLoading ? (
                      <div className="text-xs text-slate-500">Loading versions...</div>
                    ) : versions.length === 0 ? (
                      <div className="text-xs text-slate-500">No historical versions recorded yet.</div>
                    ) : (
                      versions.map((v) => (
                        <div key={v.id} className="flex items-center justify-between gap-2 text-xs bg-white p-2.5 rounded-lg border border-slate-200">
                          <div>
                            <span className="font-bold text-slate-900">v{v.version_number}</span>
                            <span className="text-slate-500 ml-2">by {v.created_by}</span>
                            {v.rollback_from_version && (
                              <span className="text-amber-700 ml-2">(rollback from v{v.rollback_from_version})</span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={rollingBack}
                            onClick={() => handleRollback(doc.id, v.id, v.version_number)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-600 text-white text-[11px] font-bold hover:bg-amber-700 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Rollback
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
