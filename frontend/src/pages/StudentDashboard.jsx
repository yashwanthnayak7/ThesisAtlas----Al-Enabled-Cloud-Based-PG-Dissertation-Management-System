import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import Pipeline from '../components/Pipeline';
import StatusPill from '../components/StatusPill';
import ProgressRing from '../components/ProgressRing';
import { SkeletonDashboard } from '../components/Skeleton';
import Footer from '../components/Footer';
import PlagiarismReportModal from '../components/PlagiarismReportModal';
import DiscussionThread from '../components/DiscussionThread';
import ComplianceReport from '../components/ComplianceReport';
import DeadlineBadge from '../components/DeadlineBadge';
import {
  Upload, FileText, Download, Award, Search,
  Plus, ChevronDown, AlertTriangle, CheckCircle2, Clock, Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function StudentDashboard() {
  const { user } = useAuth();
  const [dissertations, setDissertations] = useState([]);
  const [activeDiss, setActiveDiss] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [loading, setLoading] = useState(true);

  // New chapter form
  const [title, setTitle] = useState('');
  const [chapterNum, setChapterNum] = useState(1);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  // New dissertation form
  const [dissTitle, setDissTitle] = useState('');
  const [showDissForm, setShowDissForm] = useState(false);

  // Plagiarism check
  const [checkingPlagiarism, setCheckingPlagiarism] = useState(null);
  const [plagiarismReport, setPlagiarismReport] = useState(null);

  const fetchDissertations = useCallback(async () => {
    try {
      const res = await api.get('/dissertations/');
      setDissertations(res.data);
      if (res.data.length > 0 && !activeDiss) {
        setActiveDiss(res.data[0]);
        setChapters(res.data[0].chapters || []);
      }
    } catch {
      toast.error('Failed to load dissertations');
    } finally {
      setLoading(false);
    }
  }, [activeDiss]);

  useEffect(() => {
    fetchDissertations();
  }, [fetchDissertations]);

  const selectDiss = async (d) => {
    setActiveDiss(d);
    try {
      const res = await api.get(`/chapters/dissertation/${d.id}`);
      setChapters(res.data);
    } catch {
      setChapters(d.chapters || []);
    }
  };

  const createDissertation = async (e) => {
    e.preventDefault();
    if (!dissTitle.trim()) return;
    try {
      const res = await api.post('/dissertations/', { title: dissTitle });
      toast.success('Dissertation created!');
      setDissTitle('');
      setShowDissForm(false);
      await fetchDissertations();
      setActiveDiss(res.data);
      setChapters([]);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to create');
    }
  };

  const uploadChapter = async (e) => {
    e.preventDefault();
    if (!file || !title.trim() || !activeDiss) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('dissertation_id', activeDiss.id);
    formData.append('title', title);
    formData.append('chapter_number', chapterNum);
    formData.append('file', file);

    try {
      await api.post('/chapters/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Chapter uploaded!');
      setTitle('');
      setFile(null);
      setChapterNum(chapterNum + 1);
      if (fileRef.current) fileRef.current.value = '';
      const res = await api.get(`/chapters/dissertation/${activeDiss.id}`);
      setChapters(res.data);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const uploadRevision = async (chapterId, revFile) => {
    const formData = new FormData();
    formData.append('file', revFile);

    try {
      await api.post(`/chapters/${chapterId}/revise`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Revision uploaded!');
      const res = await api.get(`/chapters/dissertation/${activeDiss.id}`);
      setChapters(res.data);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Revision failed');
    }
  };

  const runPlagiarismCheck = async (chapterId, chapterTitle) => {
    setCheckingPlagiarism(chapterId);
    try {
      const res = await api.post(`/chapters/${chapterId}/plagiarism-check`);
      toast.success(`Plagiarism check: ${res.data.plagiarism_score}% similarity (${res.data.status})`);
      setPlagiarismReport({ data: res.data, chapterTitle: chapterTitle || 'Chapter' });
      const chapRes = await api.get(`/chapters/dissertation/${activeDiss.id}`);
      setChapters(chapRes.data);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Plagiarism check failed');
    } finally {
      setCheckingPlagiarism(null);
    }
  };

  const downloadFile = async (fileId, filename) => {
    try {
      const res = await api.get(`/chapters/files/${fileId}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url; a.download = filename; a.click();
      URL.revokeObjectURL(url);
    } catch { toast.error('Download failed'); }
  };

  const downloadCertificate = async () => {
    if (!activeDiss) return;
    try {
      const res = await api.get(`/dissertations/${activeDiss.id}/certificate`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      window.open(url, '_blank');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Certificate not available yet');
    }
  };

  const fmtSize = (n) => {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return Math.round(n / 1024) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  };

  // Compute stats
  const approvedCount = chapters.filter((c) => c.status === 'Approved').length;
  const totalCount = chapters.length;
  const completionPercent = totalCount > 0 ? (approvedCount / totalCount) * 100 : 0;
  const isGuideComplete = totalCount > 0 && approvedCount === totalCount;
  const isComplete = isGuideComplete && activeDiss?.hod_approved;
  const awaitingHod = isGuideComplete && !activeDiss?.hod_approved;
  const revisionCount = chapters.filter((c) => c.status === 'Revision Needed').length;
  const pendingCount = chapters.filter((c) => c.status === 'Submitted' || c.status === 'Under Review').length;

  const getPlagiarismColor = (score) => {
    if (score < 15) return 'var(--green)';
    if (score < 30) return 'var(--gold)';
    return 'var(--coral)';
  };

  if (loading) return <SkeletonDashboard />;

  return (
    <div className="min-h-screen flex flex-col">
      <div className="flex-1 max-w-[1180px] mx-auto px-7 animate-fade-in w-full">
        {/* Header */}
        <div className="pt-10 pb-2">
          <h2 className="font-serif text-2xl lg:text-3xl font-semibold">Your dissertation</h2>
          <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>
            Signed in as {user?.name}
          </p>
        </div>

        {/* Dissertation selector */}
        <div className="flex items-center gap-3 flex-wrap mb-6 mt-2">
          <span className="badge badge-teal">{user?.institution}</span>
          {activeDiss?.guide && (
            <span className="badge badge-gold">Guide: {activeDiss.guide.name}</span>
          )}
          {activeDiss?.deadline && <DeadlineBadge deadline={activeDiss.deadline} />}
          {dissertations.length > 1 &&
            dissertations.map((d) => (
              <button
                key={d.id}
                onClick={() => selectDiss(d)}
                className={`badge cursor-pointer transition-all ${activeDiss?.id === d.id ? 'badge-gold' : ''}`}
                style={activeDiss?.id !== d.id ? { background: 'var(--surface-2)', color: 'var(--muted)' } : {}}
              >
                {d.title}
              </button>
            ))}
          <button
            onClick={() => setShowDissForm(!showDissForm)}
            className="badge cursor-pointer transition-all hover:border-[var(--gold)]"
            style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}
          >
            <Plus size={12} /> New dissertation
          </button>
        </div>

        {/* New dissertation form */}
        {showDissForm && (
          <form onSubmit={createDissertation} className="card p-5 mb-6 flex flex-wrap items-end gap-3 animate-slide-up">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>Dissertation title</label>
              <input type="text" value={dissTitle} onChange={(e) => setDissTitle(e.target.value)} placeholder="e.g. Machine Learning in Healthcare" required className="input-field" />
            </div>
            <button type="submit" className="btn-primary">Create</button>
          </form>
        )}

        {!activeDiss && !showDissForm ? (
          <div className="card p-12 text-center" style={{ color: 'var(--muted)' }}>
            <FileText size={40} className="mx-auto mb-3 opacity-40" />
            <p className="text-sm">No dissertation yet. Create one to start uploading chapters.</p>
            <button onClick={() => setShowDissForm(true)} className="btn-primary mt-4"><Plus size={16} /> Create dissertation</button>
          </div>
        ) : activeDiss && (
          <>
            {/* KPI row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <div className="card p-5 flex items-center gap-4">
                <ProgressRing percent={completionPercent} size={60} strokeWidth={6} />
                <div>
                  <span className="text-xs font-semibold block" style={{ color: 'var(--muted)' }}>Progress</span>
                  <b className="font-serif text-lg">{approvedCount}/{totalCount}</b>
                </div>
              </div>
              <div className="card p-5">
                <div className="flex items-center gap-2 mb-1">
                  <CheckCircle2 size={14} style={{ color: 'var(--green)' }} />
                  <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Approved</span>
                </div>
                <b className="font-serif text-2xl" style={{ color: 'var(--green)' }}>{approvedCount}</b>
              </div>
              <div className="card p-5">
                <div className="flex items-center gap-2 mb-1">
                  <Clock size={14} style={{ color: 'var(--gold)' }} />
                  <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Pending</span>
                </div>
                <b className="font-serif text-2xl" style={{ color: 'var(--gold)' }}>{pendingCount}</b>
              </div>
              <div className="card p-5">
                <div className="flex items-center gap-2 mb-1">
                  <AlertTriangle size={14} style={{ color: 'var(--coral)' }} />
                  <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Revisions</span>
                </div>
                <b className="font-serif text-2xl" style={{ color: 'var(--coral)' }}>{revisionCount}</b>
              </div>
            </div>

            {/* Certificate banner — awaiting HOD */}
            {awaitingHod && !isComplete && (
              <div className="card p-5 mb-6 flex items-center justify-between flex-wrap gap-3" style={{ background: 'var(--teal-soft)', borderColor: 'var(--teal)' }}>
                <div className="flex items-center gap-3">
                  <Clock size={20} style={{ color: 'var(--teal)' }} />
                  <div>
                    <b className="text-sm block" style={{ color: 'var(--teal)' }}>🎓 All chapters approved by your guide!</b>
                    <span className="text-xs" style={{ color: 'var(--muted)' }}>Awaiting HOD final sign-off to unlock your completion certificate.</span>
                  </div>
                </div>
                <span className="badge" style={{ background: 'var(--teal-soft)', color: 'var(--teal)', borderColor: 'var(--teal)' }}>
                  <Clock size={12} /> Pending HOD Approval
                </span>
              </div>
            )}

            {/* Certificate banner — ready */}
            {isComplete && (
              <div className="card p-5 mb-6 flex items-center justify-between flex-wrap gap-3" style={{ background: 'var(--green-soft)', borderColor: 'var(--green)' }}>
                <div className="flex items-center gap-3">
                  <Sparkles size={22} style={{ color: 'var(--green)' }} />
                  <div>
                    <b className="text-sm block" style={{ color: 'var(--green)' }}>🎉 Dissertation complete &amp; HOD approved!</b>
                    <span className="text-xs" style={{ color: 'var(--muted)' }}>Your completion certificate is ready. University: <b>{user?.institution}</b></span>
                  </div>
                </div>
                <button onClick={downloadCertificate} className="btn-approve"><Award size={16} /> Download Certificate</button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-5 items-start pb-16">
              {/* Pipeline */}
              <Pipeline chapters={chapters} />

              {/* Chapters + Upload */}
              <div className="card p-6">
                <div className="flex justify-between items-center mb-4 flex-wrap gap-3">
                  <h3 className="font-serif text-lg font-semibold">Chapters &amp; versions</h3>
                  <span className="badge badge-teal">{chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'}</span>
                </div>

                {/* Chapter cards */}
                <div className="space-y-4">
                  {chapters.length === 0 && (
                    <div className="text-center py-8 text-sm" style={{ color: 'var(--muted)' }}>No chapters uploaded yet.</div>
                  )}
                  {chapters.map((c) => (
                    <div key={c.id} className="p-4 rounded-xl border" style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}>
                      <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
                        <div className="flex items-center gap-2">
                          <b className="text-sm">{c.title}</b>
                          <span className="text-xs" style={{ color: 'var(--muted)' }}>v{c.version}</span>
                          {c.deadline && <DeadlineBadge deadline={c.deadline} />}
                        </div>
                        <StatusPill status={c.status} />
                      </div>

                      <div className="flex items-center gap-4 flex-wrap text-xs">
                        {/* Plagiarism */}
                        {c.plagiarism_score != null ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold" style={{ color: getPlagiarismColor(c.plagiarism_score) }}>{c.plagiarism_score}%</span>
                            <div className="plagiarism-meter w-12"><div className="plagiarism-meter-fill" style={{ width: `${Math.min(c.plagiarism_score, 100)}%`, background: getPlagiarismColor(c.plagiarism_score) }} /></div>
                            <button onClick={() => runPlagiarismCheck(c.id, c.title)} disabled={checkingPlagiarism === c.id} className="font-semibold hover:underline" style={{ color: 'var(--purple)' }}>
                              <Search size={11} className="inline" /> {checkingPlagiarism === c.id ? 'Checking…' : 'Report'}
                            </button>
                          </div>
                        ) : (
                          <button onClick={() => runPlagiarismCheck(c.id, c.title)} disabled={checkingPlagiarism === c.id} className="font-semibold hover:underline" style={{ color: 'var(--purple)' }}>
                            <Search size={12} className="inline mr-0.5" />{checkingPlagiarism === c.id ? 'Checking…' : 'Plagiarism check'}
                          </button>
                        )}

                        {/* File download */}
                        {c.files && c.files.length > 0 && (
                          <button onClick={() => downloadFile(c.files[0].id, c.files[0].filename)} className="font-semibold hover:underline" style={{ color: 'var(--teal)' }}>
                            <Download size={12} className="inline mr-0.5" />{c.files[0].filename} ({fmtSize(c.files[0].file_size)})
                          </button>
                        )}

                        {/* Revision upload */}
                        {c.status === 'Revision Needed' && (
                          <label className="font-semibold cursor-pointer hover:underline" style={{ color: 'var(--teal)' }}>
                            <Upload size={12} className="inline mr-0.5" />Upload revision
                            <input type="file" accept=".pdf,.docx" className="hidden" onChange={(e) => { if (e.target.files[0]) uploadRevision(c.id, e.target.files[0]); }} />
                          </label>
                        )}
                      </div>

                      {/* Feedback */}
                      {c.feedback && (
                        <div className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>
                          <b>Feedback:</b> {c.feedback}
                          {c.score != null && <span className="font-serif font-semibold ml-2" style={{ color: 'var(--text)' }}>Score: {c.score}/10</span>}
                        </div>
                      )}

                      {/* Rubric scores */}
                      {c.rubric_scores && c.rubric_scores.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {c.rubric_scores.map((rs) => (
                            <span key={rs.id} className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: 'var(--gold-soft)', color: 'var(--gold)' }}>
                              {rs.criterion}: {rs.score}/{rs.max_score}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Compliance check */}
                      <ComplianceReport chapterId={c.id} />

                      {/* Discussion thread */}
                      <DiscussionThread chapterId={c.id} />
                    </div>
                  ))}
                </div>

                {/* Upload form */}
                <form onSubmit={uploadChapter} className="mt-6 space-y-3">
                  <h4 className="font-serif font-semibold text-base mb-1">Upload new chapter</h4>
                  <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Chapter 4 — Results & Discussion" required className="input-field" />
                  <div className="flex flex-wrap gap-3 items-end">
                    <div className="w-24">
                      <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--muted)' }}>Ch. #</label>
                      <input type="number" min={1} value={chapterNum} onChange={(e) => setChapterNum(+e.target.value)} className="input-field" />
                    </div>
                    <div className="flex-1">
                      <label
                        className={`dropzone ${file ? 'has-file' : ''}`}
                        onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('drag'); }}
                        onDragLeave={(e) => e.currentTarget.classList.remove('drag')}
                        onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('drag'); if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); }}
                      >
                        <Upload size={20} style={{ color: 'var(--gold)' }} />
                        {file ? <span className="text-sm font-semibold">{file.name}</span> : <span className="text-sm"><b>Choose a PDF or DOCX</b> or drag it here</span>}
                        <span className="text-xs">{file ? `${fmtSize(file.size)} · click to change` : 'Up to 25 MB'}</span>
                        <input type="file" ref={fileRef} accept=".pdf,.docx" className="hidden" onChange={(e) => setFile(e.target.files[0] || null)} />
                      </label>
                    </div>
                  </div>
                  <button type="submit" disabled={uploading} className="btn-primary">{uploading ? 'Uploading…' : 'Upload draft'}</button>
                </form>
              </div>
            </div>
          </>
        )}
      </div>
      <Footer />

      {/* Plagiarism Report Modal */}
      {plagiarismReport && (
        <PlagiarismReportModal
          data={plagiarismReport.data}
          chapterTitle={plagiarismReport.chapterTitle}
          onClose={() => setPlagiarismReport(null)}
        />
      )}
    </div>
  );
}
