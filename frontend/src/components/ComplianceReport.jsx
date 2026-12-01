import { useState } from 'react';
import { FileCheck, AlertCircle, AlertTriangle, Info, Loader } from 'lucide-react';
import api from '../api';
import toast from 'react-hot-toast';

const SEVERITY_CONFIG = {
  error: { icon: AlertCircle, color: 'var(--coral)', bg: 'var(--coral-soft)', label: 'Error' },
  warning: { icon: AlertTriangle, color: 'var(--gold)', bg: 'var(--gold-soft)', label: 'Warning' },
  info: { icon: Info, color: 'var(--teal)', bg: 'var(--teal-soft)', label: 'Info' },
};

export default function ComplianceReport({ chapterId }) {
  const [report, setReport] = useState(null);
  const [checking, setChecking] = useState(false);

  const runCheck = async () => {
    setChecking(true);
    try {
      const res = await api.post(`/compliance/${chapterId}/check`);
      setReport(res.data);
      if (res.data.errors > 0) {
        toast.error(`${res.data.errors} error(s) found in format check`);
      } else if (res.data.warnings > 0) {
        toast(`${res.data.warnings} warning(s) found`, { icon: '⚠️' });
      } else {
        toast.success('Format check passed!');
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Compliance check failed');
    } finally {
      setChecking(false);
    }
  };

  if (!report) {
    return (
      <button
        onClick={runCheck}
        disabled={checking}
        className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
        style={{ color: 'var(--teal)' }}
      >
        {checking ? (
          <><Loader size={12} className="animate-spin" /> Checking…</>
        ) : (
          <><FileCheck size={12} /> Format check</>
        )}
      </button>
    );
  }

  const overallColor = report.errors > 0 ? 'var(--coral)' : report.warnings > 0 ? 'var(--gold)' : 'var(--green)';
  const overallLabel = report.errors > 0 ? 'Issues Found' : report.warnings > 0 ? 'Warnings' : 'Passed';

  return (
    <div className="mt-2">
      <div className="flex items-center justify-between flex-wrap gap-2 p-3 rounded-xl mb-2" style={{ background: 'var(--surface-2)' }}>
        <div className="flex items-center gap-2">
          <FileCheck size={16} style={{ color: overallColor }} />
          <span className="text-xs font-semibold" style={{ color: overallColor }}>{overallLabel}</span>
          <span className="text-xs" style={{ color: 'var(--muted)' }}>
            {report.word_count.toLocaleString()} words · ~{report.page_estimate} pages
          </span>
        </div>
        <div className="flex items-center gap-2">
          {report.errors > 0 && <span className="badge" style={{ background: 'var(--coral-soft)', color: 'var(--coral)' }}>{report.errors} errors</span>}
          {report.warnings > 0 && <span className="badge" style={{ background: 'var(--gold-soft)', color: 'var(--gold)' }}>{report.warnings} warnings</span>}
          {report.infos > 0 && <span className="badge" style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}>{report.infos} tips</span>}
          <button onClick={runCheck} disabled={checking} className="text-[10px] font-semibold hover:underline" style={{ color: 'var(--muted)' }}>Re-run</button>
        </div>
      </div>
      {report.issues.length > 0 && (
        <div className="space-y-1.5">
          {report.issues.map((issue, idx) => {
            const config = SEVERITY_CONFIG[issue.severity] || SEVERITY_CONFIG.info;
            const Icon = config.icon;
            return (
              <div key={idx} className="flex gap-2.5 items-start p-2.5 rounded-lg text-xs" style={{ background: config.bg }}>
                <Icon size={14} style={{ color: config.color }} className="flex-none mt-0.5" />
                <div className="flex-1 min-w-0">
                  <span className="font-semibold" style={{ color: config.color }}>{issue.message}</span>
                  {issue.details && <p className="mt-0.5 leading-relaxed" style={{ color: 'var(--muted)' }}>{issue.details}</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

