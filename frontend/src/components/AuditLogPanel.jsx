import { useState, useEffect, useCallback } from 'react';
import { Shield, ChevronDown, RefreshCw, Filter } from 'lucide-react';
import api from '../api';

const ACTION_ICONS = {
  chapter_uploaded: '📄', chapter_revised: '🔄', chapter_reviewed: '✅',
  chapter_reviewed_rubric: '⭐', dissertation_created: '📝', guide_assigned: '👤',
  hod_approved: '🏛️', user_registered: '🆕', user_login: '🔑', deadline_set: '⏰',
};

export default function AuditLogPanel() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('');
  const [actions, setActions] = useState([]);
  const [expanded, setExpanded] = useState(false);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (actionFilter) params.set('action', actionFilter);
      const res = await api.get(`/audit/logs?${params}`);
      setLogs(res.data);
    } catch { /* silent */ } finally { setLoading(false); }
  }, [actionFilter]);

  const fetchActions = useCallback(async () => {
    try {
      const res = await api.get('/audit/logs/actions');
      setActions(res.data.actions || []);
    } catch { /* silent */ }
  }, []);

  useEffect(() => { if (expanded) { fetchLogs(); fetchActions(); } }, [expanded, fetchLogs, fetchActions]);

  const timeAgo = (dateStr) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  return (
    <div className="card p-6">
      <button onClick={() => setExpanded(!expanded)} className="w-full flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Shield size={18} style={{ color: 'var(--gold)' }} />
          <h3 className="font-serif text-lg font-semibold">Audit Trail</h3>
        </div>
        <ChevronDown size={16} style={{ color: 'var(--muted)', transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
      </button>

      {expanded && (
        <div className="mt-4 animate-fade-in">
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <Filter size={13} style={{ color: 'var(--muted)' }} />
            <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="text-xs px-2 py-1.5 rounded-lg border bg-transparent" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>
              <option value="">All actions</option>
              {actions.map((a) => <option key={a} value={a}>{a.replace(/_/g, ' ')}</option>)}
            </select>
            <button onClick={fetchLogs} className="p-1.5 rounded-full hover:opacity-80" style={{ color: 'var(--muted)' }}><RefreshCw size={13} /></button>
          </div>
          <div className="max-h-[400px] overflow-y-auto space-y-0">
            {loading ? (
              <div className="py-6 text-center text-xs" style={{ color: 'var(--muted)' }}>Loading audit trail…</div>
            ) : logs.length === 0 ? (
              <div className="py-6 text-center text-xs" style={{ color: 'var(--muted)' }}>No audit logs found.</div>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="flex gap-3 items-start py-2.5 border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
                  <span className="text-base flex-none mt-0.5">{ACTION_ICONS[log.action] || '📋'}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold">{log.user_name || 'System'}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold uppercase" style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}>{log.action.replace(/_/g, ' ')}</span>
                    </div>
                    {log.detail && <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--muted)' }}>{log.detail}</p>}
                  </div>
                  <span className="text-[10px] flex-none" style={{ color: 'var(--muted)' }}>{timeAgo(log.created_at)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

