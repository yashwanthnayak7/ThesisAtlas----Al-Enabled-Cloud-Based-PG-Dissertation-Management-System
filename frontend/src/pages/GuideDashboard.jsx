import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import StatusPill from '../components/StatusPill';
import { SkeletonDashboard } from '../components/Skeleton';
import Footer from '../components/Footer';
import PlagiarismReportModal from '../components/PlagiarismReportModal';
import DiscussionThread from '../components/DiscussionThread';
import ComplianceReport from '../components/ComplianceReport';
import RubricReview from '../components/RubricReview';
import DeadlineBadge from '../components/DeadlineBadge';
import {
  CheckCircle, AlertTriangle, Download, FileText, Eye,
  UserPlus, Search, Shield, Users, Calendar,
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function GuideDashboard() {
  const { user } = useAuth();
  const [dissertations, setDissertations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('pending');

  // Review form
  const [feedback, setFeedback] = useState('');
  const [score, setScore] = useState(7);
  const [reviewing, setReviewing] = useState(false);
  const [rubricScores, setRubricScores] = useState(null);
  const [useRubric, setUseRubric] = useState(false);

  // Plagiarism
  const [checkingPlagiarism, setCheckingPlagiarism] = useState(false);
  const [plagiarismReport, setPlagiarismReport] = useState(null);

  // Deadline
  const [deadlineInput, setDeadlineInput] = useState('');

  const fetchQueue = useCallback(async () => {
    try {
      const res = await api.get('/dissertations/');
      setDissertations(res.data);
    } catch {
      toast.error('Failed to load review queue');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchQueue(); }, [fetchQueue]);

  // Build queue items
  const queueItems = [];
  const allChapters = [];
  const unassignedDiss = [];

  dissertations.forEach((d) => {
    if (!d.guide_id) { unassignedDiss.push(d); }
    (d.chapters || []).forEach((c) => {
      if (c.status === 'Submitted' || c.status === 'Under Review') {
        queueItems.push({ dissertation: d, chapter: c });
      }
      allChapters.push({ dissertation: d, chapter: c });
    });
  });

  const selectItem = async (item) => {
    setSelected(item);
    setFeedback(item.chapter.feedback || '');
    setScore(item.chapter.score || 7);
    setRubricScores(null);
    setUseRubric(false);

    if (item.chapter.status === 'Submitted') {
      try {
        await api.put(`/chapters/${item.chapter.id}/review`, {
          status: 'Under Review',
          feedback: item.chapter.feedback || null,
          score: item.chapter.score || null,
        });
        await fetchQueue();
      } catch { /* silent */ }
    }
  };

  const handleReview = async (status) => {
    if (!selected) return;
    setReviewing(true);
    try {
      if (useRubric && rubricScores && rubricScores.length > 0) {
        const avgScore = (rubricScores.reduce((sum, s) => sum + s.score, 0) / rubricScores.length).toFixed(1);
        await api.put(`/chapters/${selected.chapter.id}/review-rubric`, {
          status,
          feedback: feedback || (status === 'Approved' ? `Score ${avgScore}/10 — approved.` : 'Please revise and resubmit.'),
          score: parseFloat(avgScore),
          rubric_scores: rubricScores,
        });
      } else {
        await api.put(`/chapters/${selected.chapter.id}/review`, {
          status,
          feedback: feedback || (status === 'Approved' ? `Score ${score}/10 — approved.` : 'Please revise and resubmit.'),
          score: parseFloat(score),
        });
      }
      toast.success(status === 'Approved' ? 'Chapter approved!' : 'Revision requested.');
      setSelected(null);
      await fetchQueue();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Review failed');
    } finally {
      setReviewing(false);
    }
  };

  const assignGuide = async (dissertationId) => {
    try {
      await api.put(`/dissertations/${dissertationId}/assign-guide`);
      toast.success('You are now assigned as guide!');
      await fetchQueue();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Assignment failed');
    }
  };

  const runPlagiarismCheck = async (chapterId, chapterTitle) => {
    setCheckingPlagiarism(true);
    try {
      const res = await api.post(`/chapters/${chapterId}/plagiarism-check`);
      toast.success(`Plagiarism: ${res.data.plagiarism_score}% (${res.data.status})`);
      setPlagiarismReport({ data: res.data, chapterTitle: chapterTitle || 'Chapter' });
      await fetchQueue();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Check failed');
    } finally {
      setCheckingPlagiarism(false);
    }
  };

  const downloadFile = async (fileId, filename) => {
    try {
      const res = await api.get(`/chapters/files/${fileId}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
      URL.revokeObjectURL(url);
    } catch { toast.error('Download failed'); }
  };

  const setDeadline = async (chapterId) => {
    if (!deadlineInput) return;
    try {
      await api.put(`/chapters/${chapterId}/deadline`, { deadline: new Date(deadlineInput).toISOString() });
      toast.success('Deadline set!');
      setDeadlineInput('');
      await fetchQueue();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to set deadline');
    }
  };

  const fmtSize = (n) => {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return Math.round(n / 1024) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  };

  const getPlagiarismColor = (s) => {
    if (s < 15) return 'var(--green)';
    if (s < 30) return 'var(--gold)';
    return 'var(--coral)';
  };

  if (loading) return <SkeletonDashboard />;

  return (
    <div className="min-h-screen flex flex-col">
      <div className="flex-1 max-w-[1180px] mx-auto px-7 animate-fade-in w-full">
        <div className="pt-10 pb-2">
          <h2 className="font-serif text-2xl lg:text-3xl font-semibold">Review queue</h2>
          <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>Signed in as {user?.name}</p>
        </div>

        <div className="flex items-center gap-3 mb-6 mt-2 flex-wrap">
          <span className="badge badge-teal">{user?.institution}</span>
          <span className="badge badge-gold">{queueItems.length} pending</span>
          <span className="badge badge-green">{allChapters.filter(i => i.chapter.status === 'Approved').length} approved</span>
          <span className="badge badge-purple">{unassignedDiss.length} unassigned</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5 items-start pb-16">
          {/* Queue list */}
          <div className="card p-2">
            <div className="flex gap-1 p-1 rounded-full mx-2 mt-2 mb-1" style={{ background: 'var(--surface-2)' }}>
              {[
                { key: 'pending', label: `Pending (${queueItems.length})` },
                { key: 'all', label: `All (${allChapters.length})` },
                { key: 'unassigned', label: `Assign (${unassignedDiss.length})` },
              ].map((t) => (
                <button key={t.key} onClick={() => setTab(t.key)} className="flex-1 py-2 px-1 rounded-full font-semibold text-xs transition-all"
                  style={{ background: tab === t.key ? 'var(--text)' : 'transparent', color: tab === t.key ? 'var(--bg)' : 'var(--muted)' }}>
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'pending' && (
              queueItems.length === 0 ? (
                <div className="p-8 text-center text-sm" style={{ color: 'var(--muted)' }}><CheckCircle size={30} className="mx-auto mb-2 opacity-40" />No submissions to review.</div>
              ) : queueItems.map((item) => (
                <button key={`${item.dissertation.id}-${item.chapter.id}`} onClick={() => selectItem(item)}
                  className="w-full text-left px-4 py-3 rounded-md flex flex-col gap-1 border-b last:border-b-0 transition-all hover:bg-[var(--surface-2)]"
                  style={{ background: selected?.chapter.id === item.chapter.id ? 'var(--gold-soft)' : 'transparent', borderColor: 'var(--border)' }}>
                  <div className="flex items-center gap-2">
                    <b className="text-sm">{item.chapter.title}</b>
                    {item.chapter.deadline && <DeadlineBadge deadline={item.chapter.deadline} />}
                  </div>
                  <span className="text-xs" style={{ color: 'var(--muted)' }}>
                    {item.dissertation.student?.name || 'Student'} · {item.chapter.status}
                    {item.chapter.files?.[0] && ` · ${item.chapter.files[0].file_type.toUpperCase()}`}
                  </span>
                </button>
              ))
            )}

            {tab === 'all' && (
              allChapters.length === 0 ? (
                <div className="p-8 text-center text-sm" style={{ color: 'var(--muted)' }}>No chapters found.</div>
              ) : allChapters.map((item) => (
                <button key={`all-${item.chapter.id}`} onClick={() => selectItem(item)}
                  className="w-full text-left px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-[var(--surface-2)] transition-colors">
                  <div>
                    <div className="text-xs font-medium">{item.chapter.title}</div>
                    <div className="text-[0.65rem]" style={{ color: 'var(--muted)' }}>{item.dissertation.student?.name}</div>
                  </div>
                  <StatusPill status={item.chapter.status} />
                </button>
              ))
            )}

            {tab === 'unassigned' && (
              unassignedDiss.length === 0 ? (
                <div className="p-8 text-center text-sm" style={{ color: 'var(--muted)' }}><Users size={30} className="mx-auto mb-2 opacity-40" />All dissertations have been assigned.</div>
              ) : unassignedDiss.map((d) => (
                <div key={d.id} className="px-4 py-3 border-b last:border-b-0 flex items-center justify-between gap-3" style={{ borderColor: 'var(--border)' }}>
                  <div>
                    <b className="text-sm block">{d.title}</b>
                    <span className="text-xs" style={{ color: 'var(--muted)' }}>{d.student?.name || 'Student'} · {d.chapters?.length || 0} chapters</span>
                  </div>
                  <button onClick={() => assignGuide(d.id)} className="btn-ghost text-xs px-3 py-2"><UserPlus size={13} /> Assign me</button>
                </div>
              ))
            )}
          </div>

          {/* Review panel */}
          <div className="card p-6 min-h-[360px]">
            {!selected ? (
              <div className="flex flex-col items-center justify-center h-full py-16 text-sm" style={{ color: 'var(--muted)' }}>
                <Eye size={36} className="mb-3 opacity-40" />Select a submission from the queue to begin the review.
              </div>
            ) : (
              <div className="animate-fade-in">
                {/* Header */}
                <div className="flex justify-between items-start gap-4 flex-wrap mb-5">
                  <div>
                    <h3 className="font-serif text-xl font-semibold">{selected.chapter.title}</h3>
                    <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
                      {selected.dissertation.student?.name || 'Student'} · {selected.dissertation.institution} · version {selected.chapter.version}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {selected.chapter.deadline && <DeadlineBadge deadline={selected.chapter.deadline} />}
                    <StatusPill status={selected.chapter.status} />
                  </div>
                </div>

                {/* File card */}
                {selected.chapter.files && selected.chapter.files.length > 0 ? (
                  <div className="flex items-center gap-4 flex-wrap p-4 mb-5 rounded-xl border" style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}>
                    <span className="font-mono text-[0.65rem] font-medium px-1.5 py-0.5 rounded"
                      style={{ background: selected.chapter.files[0].file_type === 'pdf' ? 'var(--coral-soft)' : 'var(--teal-soft)', color: selected.chapter.files[0].file_type === 'pdf' ? 'var(--coral)' : 'var(--teal)' }}>
                      {selected.chapter.files[0].file_type.toUpperCase()}
                    </span>
                    <div className="flex-1 min-w-0">
                      <b className="text-sm block break-words">{selected.chapter.files[0].filename}</b>
                      <span className="text-xs" style={{ color: 'var(--muted)' }}>{fmtSize(selected.chapter.files[0].file_size)} · version {selected.chapter.files[0].version}</span>
                    </div>
                    <button onClick={() => downloadFile(selected.chapter.files[0].id, selected.chapter.files[0].filename)} className="btn-ghost text-xs px-3 py-2">
                      <Download size={14} /> Download
                    </button>
                  </div>
                ) : (
                  <div className="p-4 mb-5 rounded-xl border text-sm" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>No file attached.</div>
                )}

                {/* Plagiarism info */}
                <div className="flex items-center gap-3 mb-4 flex-wrap">
                  {selected.chapter.plagiarism_score != null ? (
                    <div className="flex items-center gap-2 flex-wrap">
                      <Shield size={14} style={{ color: getPlagiarismColor(selected.chapter.plagiarism_score) }} />
                      <span className="text-xs font-semibold" style={{ color: getPlagiarismColor(selected.chapter.plagiarism_score) }}>{selected.chapter.plagiarism_score}% similarity</span>
                      <div className="plagiarism-meter w-20"><div className="plagiarism-meter-fill" style={{ width: `${Math.min(selected.chapter.plagiarism_score, 100)}%`, background: getPlagiarismColor(selected.chapter.plagiarism_score) }} /></div>
                      <button onClick={() => runPlagiarismCheck(selected.chapter.id, selected.chapter.title)} disabled={checkingPlagiarism} className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline" style={{ color: 'var(--purple)' }}>
                        <Search size={13} />{checkingPlagiarism ? 'Checking…' : 'View / Re-run Report'}
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => runPlagiarismCheck(selected.chapter.id, selected.chapter.title)} disabled={checkingPlagiarism} className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline" style={{ color: 'var(--purple)' }}>
                      <Search size={13} />{checkingPlagiarism ? 'Checking…' : 'Run plagiarism check'}
                    </button>
                  )}
                </div>

                {/* Compliance check */}
                <ComplianceReport chapterId={selected.chapter.id} />

                {/* Version history */}
                {selected.chapter.files && selected.chapter.files.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2 mb-5 mt-3 text-xs" style={{ color: 'var(--muted)' }}>
                    <span className="font-semibold">Earlier versions:</span>
                    {selected.chapter.files.slice(1).map((f) => (
                      <button key={f.id} onClick={() => downloadFile(f.id, f.filename)} className="inline-flex items-center gap-1.5 hover:underline" style={{ color: 'var(--teal)' }}>
                        <FileText size={12} />v{f.version} · {f.filename}
                      </button>
                    ))}
                  </div>
                )}

                {/* Set deadline */}
                <div className="flex items-center gap-2 mb-4 flex-wrap">
                  <Calendar size={13} style={{ color: 'var(--muted)' }} />
                  <input type="date" value={deadlineInput} onChange={(e) => setDeadlineInput(e.target.value)}
                    className="text-xs px-2 py-1 rounded-lg border bg-transparent" style={{ borderColor: 'var(--border)', color: 'var(--text)' }} />
                  <button onClick={() => setDeadline(selected.chapter.id)} disabled={!deadlineInput}
                    className="text-xs font-semibold px-2 py-1 rounded-lg hover:opacity-80 disabled:opacity-30" style={{ color: 'var(--teal)' }}>
                    Set deadline
                  </button>
                </div>

                {/* Feedback & review controls */}
                {(selected.chapter.status === 'Under Review' || selected.chapter.status === 'Submitted') && (
                  <>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>Feedback for the student</label>
                    <textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="e.g. Strengthen the related-work comparison in section 2.3..." className="input-field min-h-[90px] resize-y mb-4" />

                    {/* Standard score */}
                    <div className="flex items-center gap-4 mb-2">
                      <label className="text-sm font-semibold min-w-[90px]" style={{ color: 'var(--muted)' }}>Score</label>
                      <input type="range" min={0} max={10} value={score} onChange={(e) => setScore(+e.target.value)} className="flex-1" style={{ accentColor: 'var(--gold)' }} />
                      <span className="font-serif font-semibold text-lg min-w-[34px] text-right">{score}</span>
                    </div>

                    {/* Rubric scoring */}
                    <RubricReview
                      onScoresChange={(scores) => { setRubricScores(scores); setUseRubric(true); }}
                      initialScores={selected.chapter.rubric_scores || []}
                    />

                    <div className="flex gap-3 flex-wrap mt-4">
                      <button onClick={() => handleReview('Approved')} disabled={reviewing} className="btn-approve">
                        <CheckCircle size={16} /> Approve chapter
                      </button>
                      <button onClick={() => handleReview('Revision Needed')} disabled={reviewing} className="btn-revise">
                        <AlertTriangle size={16} /> Request revision
                      </button>
                    </div>
                  </>
                )}

                {/* Show feedback for already-reviewed */}
                {(selected.chapter.status === 'Approved' || selected.chapter.status === 'Revision Needed') && (
                  <div className="mt-4">
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>Feedback given</label>
                    <div className="p-4 rounded-xl text-sm" style={{ background: 'var(--surface-2)', color: 'var(--text)' }}>
                      {selected.chapter.feedback || 'No feedback recorded.'}
                    </div>
                    {selected.chapter.score != null && (
                      <div className="mt-2 text-sm">
                        <span style={{ color: 'var(--muted)' }}>Score: </span>
                        <span className="font-serif font-semibold">{selected.chapter.score}/10</span>
                      </div>
                    )}
                    {selected.chapter.rubric_scores && selected.chapter.rubric_scores.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {selected.chapter.rubric_scores.map((rs) => (
                          <span key={rs.id} className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: 'var(--gold-soft)', color: 'var(--gold)' }}>
                            {rs.criterion}: {rs.score}/{rs.max_score}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Discussion thread */}
                <DiscussionThread chapterId={selected.chapter.id} />
              </div>
            )}
          </div>
        </div>
      </div>
      <Footer />

      {plagiarismReport && (
        <PlagiarismReportModal data={plagiarismReport.data} chapterTitle={plagiarismReport.chapterTitle} onClose={() => setPlagiarismReport(null)} />
      )}
    </div>
  );
}
