import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import StatusPill from '../components/StatusPill';
import { SkeletonDashboard } from '../components/Skeleton';
import ProgressRing from '../components/ProgressRing';
import Footer from '../components/Footer';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, AreaChart, Area,
} from 'recharts';
import { Users, CheckCircle, Clock, AlertTriangle, TrendingUp, Award, ShieldCheck, Lock, ScrollText } from 'lucide-react';
import toast from 'react-hot-toast';
import AuditLogPanel from '../components/AuditLogPanel';

const CHART_COLORS = ['#0E8074', '#A9791F', '#B14B3A', '#3C8A5C'];

export default function HodDashboard() {
  const { user } = useAuth();
  const [instData, setInstData] = useState(null);
  const [globalData, setGlobalData] = useState(null);
  const [dissertations, setDissertations] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const [instRes, globalRes, dissRes] = await Promise.all([
        api.get('/analytics/institution'),
        api.get('/analytics/all'),
        api.get('/dissertations/'),
      ]);
      setInstData(instRes.data);
      setGlobalData(globalRes.data);
      setDissertations(dissRes.data);
    } catch {
      toast.error('Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  const hodApproveDissertation = async (dissId, dissTitle) => {
    try {
      await api.put(`/dissertations/${dissId}/hod-approve`);
      toast.success(`✅ Final approval granted for "${dissTitle}"! Student can now download their certificate.`);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Approval failed');
    }
  };

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) return <SkeletonDashboard />;

  const kpis = instData
    ? [
        { label: 'Students', value: instData.total_students, icon: Users, color: 'var(--teal)', softColor: 'var(--teal-soft)' },
        { label: 'Approved', value: instData.approved_chapters, icon: CheckCircle, color: 'var(--green)', softColor: 'var(--green-soft)' },
        { label: 'Pending', value: instData.awaiting_review, icon: Clock, color: 'var(--gold)', softColor: 'var(--gold-soft)' },
        { label: 'Revisions', value: instData.revision_requested, icon: AlertTriangle, color: 'var(--coral)', softColor: 'var(--coral-soft)' },
      ]
    : [];

  const completionRate = instData && instData.total_chapters > 0
    ? (instData.approved_chapters / instData.total_chapters) * 100
    : 0;

  const stageData = instData
    ? instData.stage_counts.map((s) => ({ name: s.stage, value: s.count }))
    : [];

  const donutData = instData
    ? [
        { name: 'Approved', value: instData.approved_chapters },
        { name: 'In progress', value: instData.total_chapters - instData.approved_chapters },
      ]
    : [];

  const instCompData = globalData?.institution_stats?.map((s) => ({
    name: s.institution.length > 20 ? s.institution.slice(0, 20) + '…' : s.institution,
    value: s.avg_approved_per_student,
    students: s.total_students,
    approved: s.approved_chapters,
    total: s.total_chapters,
  })) || [];

  const globalStageData = globalData
    ? globalData.stage_counts.map((s) => ({ name: s.stage, value: s.count }))
    : [];

  const getStage = (d) => {
    if (!d.chapters?.length) return 'Not started';
    const hasRev = d.chapters.some((c) => c.status === 'Revision Needed');
    if (hasRev) return 'Revision Needed';
    const allApproved = d.chapters.every((c) => c.status === 'Approved');
    if (allApproved) return 'Approved';
    const stages = ['Submitted', 'Under Review', 'Revision Needed', 'Approved'];
    const minIdx = Math.min(...d.chapters.map((c) => stages.indexOf(c.status)));
    return stages[minIdx];
  };

  const initials = (name) =>
    name?.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || '?';

  const completedCount = dissertations.filter((d) => d.completed).length;

  return (
    <div className="min-h-screen flex flex-col">
      <div className="flex-1 max-w-[1180px] mx-auto px-7 animate-fade-in w-full">
        <div className="pt-10 pb-2">
          <h2 className="font-serif text-2xl lg:text-3xl font-semibold">Department overview</h2>
          <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>
            Signed in as {user?.name}
          </p>
        </div>

        <div className="flex items-center gap-3 mb-6 mt-2">
          <span className="badge badge-teal">{user?.institution}</span>
          {completedCount > 0 && (
            <span className="badge badge-green">
              <Award size={12} /> {completedCount} completed
            </span>
          )}
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
          {kpis.map((k) => (
            <div key={k.label} className="card p-5 group hover:scale-[1.02] transition-transform">
              <div className="flex items-center gap-2 mb-2">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110"
                  style={{ background: k.softColor }}
                >
                  <k.icon size={15} style={{ color: k.color }} />
                </div>
              </div>
              <b className="font-serif text-3xl block">{k.value}</b>
              <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                {k.label}
              </span>
            </div>
          ))}

          {/* Completion rate ring */}
          <div className="card p-5 flex items-center gap-4">
            <ProgressRing percent={completionRate} size={64} strokeWidth={6} label="complete" />
            <div>
              <span className="text-xs font-semibold block" style={{ color: 'var(--muted)' }}>
                Completion
              </span>
              <b className="font-serif text-lg">{instData?.total_chapters || 0} ch.</b>
            </div>
          </div>
        </div>

        {/* Charts row */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-5 mb-6">
          {/* Stage bar chart */}
          <div className="card p-6">
            <h3 className="font-serif text-base font-semibold mb-1">Chapters by stage</h3>
            <p className="text-xs mb-4" style={{ color: 'var(--muted)' }}>
              Live count within your institution
            </p>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={stageData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <Tooltip
                  contentStyle={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={46}>
                  {stageData.map((entry, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Donut chart */}
          <div className="card p-6">
            <h3 className="font-serif text-base font-semibold mb-1">Batch completion</h3>
            <p className="text-xs mb-4" style={{ color: 'var(--muted)' }}>
              Chapters approved vs. in progress
            </p>
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie
                  data={donutData}
                  cx="50%"
                  cy="50%"
                  innerRadius={65}
                  outerRadius={90}
                  paddingAngle={3}
                  dataKey="value"
                >
                  <Cell fill="var(--green)" />
                  <Cell fill="var(--border)" />
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: 12 }}
                  formatter={(value) => <span style={{ color: 'var(--text)' }}>{value}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Student roster */}
        <div className="card p-6 mb-8">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
            <h3 className="font-serif text-base font-semibold">Student roster</h3>
            <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
              {dissertations.length} dissertation{dissertations.length !== 1 ? 's' : ''}
            </span>
          </div>
          {dissertations.length === 0 ? (
            <p className="text-sm py-6 text-center" style={{ color: 'var(--muted)' }}>
              No students from your institution yet.
            </p>
          ) : (
            <div className="space-y-0">
              {dissertations.map((d) => {
                const stage = getStage(d);
                const chapCount = d.chapters?.length || 0;
                const approvedChapCount = d.chapters?.filter(c => c.status === 'Approved').length || 0;
                const allGuideApproved = chapCount > 0 && approvedChapCount === chapCount;
                const hodApproved = d.hod_approved;
                const needsHodApproval = allGuideApproved && !hodApproved;
                return (
                  <div
                    key={d.id}
                    className="py-3 border-b last:border-b-0"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-center justify-between group">
                      <div className="flex items-center gap-3">
                        <span
                          className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold font-serif transition-transform group-hover:scale-110"
                          style={{ background: 'var(--gold-soft)', color: 'var(--gold)' }}
                        >
                          {initials(d.student?.name)}
                        </span>
                        <div>
                          <span className="text-sm font-medium block">{d.student?.name || 'Student'}</span>
                          <span className="text-xs" style={{ color: 'var(--muted)' }}>
                            {d.title} · {approvedChapCount}/{chapCount} approved
                            {d.guide && ` · Guide: ${d.guide.name}`}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {hodApproved && (
                          <span className="badge badge-green text-[10px]">
                            <Award size={10} /> Cert. Unlocked
                          </span>
                        )}
                        {d.completed && !hodApproved && (
                          <span className="badge text-[10px]" style={{ background: 'var(--gold-soft)', color: 'var(--gold)', borderColor: 'var(--gold)' }}>
                            <Award size={10} /> Guide Approved
                          </span>
                        )}
                        <StatusPill status={stage} />
                      </div>
                    </div>

                    {/* HOD Final Approval Action */}
                    {needsHodApproval && (
                      <div
                        className="mt-3 ml-12 flex items-center justify-between rounded-xl px-4 py-3"
                        style={{
                          background: 'linear-gradient(135deg, var(--gold-soft), #FFF8E1)',
                          border: '1px solid var(--gold)',
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <ShieldCheck size={16} style={{ color: 'var(--gold)' }} />
                          <div>
                            <span className="text-xs font-semibold block" style={{ color: 'var(--gold)' }}>
                              All chapters approved by guide — awaiting your final sign-off
                            </span>
                            <span className="text-xs" style={{ color: 'var(--muted)' }}>
                              Click to unlock the completion certificate for this student
                            </span>
                          </div>
                        </div>
                        <button
                          id={`hod-approve-${d.id}`}
                          onClick={() => hodApproveDissertation(d.id, d.title)}
                          className="btn-approve flex items-center gap-1.5 text-xs"
                        >
                          <ShieldCheck size={14} /> Give Final Approval
                        </button>
                      </div>
                    )}

                    {hodApproved && (
                      <div
                        className="mt-2 ml-12 flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg"
                        style={{ background: 'var(--green-soft)', color: 'var(--green)' }}
                      >
                        <Lock size={12} />
                        Certificate unlocked — student can download their certificate
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Audit Trail */}
        <div className="card p-6 mb-8">
          <div className="flex items-center gap-2 mb-4">
            <ScrollText size={18} style={{ color: 'var(--purple)' }} />
            <h3 className="font-serif text-base font-semibold">Audit trail</h3>
          </div>
          <AuditLogPanel />
        </div>

        {/* Global analytics */}
        <div className="pt-6 pb-2">
          <h2 className="font-serif text-xl font-semibold">Across all institutions</h2>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            Every institution with active students
          </p>
        </div>

        {/* Global KPIs */}
        {globalData && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6 mt-4">
            <div className="card p-5">
              <div className="flex items-center gap-2 mb-1">
                <Users size={14} style={{ color: 'var(--teal)' }} />
                <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Total students</span>
              </div>
              <b className="font-serif text-2xl">{globalData.total_students}</b>
            </div>
            <div className="card p-5">
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp size={14} style={{ color: 'var(--gold)' }} />
                <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Total chapters</span>
              </div>
              <b className="font-serif text-2xl">{globalData.total_chapters}</b>
            </div>
            <div className="card p-5">
              <div className="flex items-center gap-2 mb-1">
                <CheckCircle size={14} style={{ color: 'var(--green)' }} />
                <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Approved</span>
              </div>
              <b className="font-serif text-2xl">{globalData.approved_chapters}</b>
            </div>
            <div className="card p-5">
              <div className="flex items-center gap-2 mb-1">
                <AlertTriangle size={14} style={{ color: 'var(--coral)' }} />
                <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Needs revision</span>
              </div>
              <b className="font-serif text-2xl">{globalData.revision_requested}</b>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-5 mb-16">
          {/* Institution comparison bar */}
          <div className="card p-6">
            <h3 className="font-serif text-base font-semibold mb-1">Institution comparison</h3>
            <p className="text-xs mb-4" style={{ color: 'var(--muted)' }}>
              Average approved chapters per student
            </p>
            <ResponsiveContainer width="100%" height={Math.max(200, instCompData.length * 45)}>
              <BarChart data={instCompData} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <YAxis
                  dataKey="name"
                  type="category"
                  tick={{ fontSize: 11, fill: 'var(--muted)' }}
                  width={120}
                />
                <Tooltip
                  contentStyle={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  formatter={(value, name, props) => [
                    `${value} avg approved`,
                    `${props.payload.students} students`,
                  ]}
                />
                <Bar dataKey="value" fill="var(--gold)" radius={[0, 6, 6, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Global pipeline donut */}
          <div className="card p-6">
            <h3 className="font-serif text-base font-semibold mb-1">Overall pipeline mix</h3>
            <p className="text-xs mb-4" style={{ color: 'var(--muted)' }}>
              Every dissertation, every institution
            </p>
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie
                  data={globalStageData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {globalStageData.map((entry, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: 12 }}
                  formatter={(value) => <span style={{ color: 'var(--text)' }}>{value}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
