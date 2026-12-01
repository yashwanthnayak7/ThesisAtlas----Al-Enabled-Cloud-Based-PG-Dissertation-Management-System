import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen, CheckSquare, BarChart3, ArrowRight,
  Shield, Zap, Globe, FileCheck, Lock, TrendingUp,
} from 'lucide-react';
import Footer from '../components/Footer';
import DissertationLifecycleViz from '../components/DissertationLifecycleViz';

const roles = [
  {
    key: 'student',
    icon: BookOpen,
    title: 'Student',
    desc: 'Submit chapters, track review status, get completion certificates',
    color: 'var(--teal)',
    colorSoft: 'var(--teal-soft)',
  },
  {
    key: 'guide',
    icon: CheckSquare,
    title: 'Guide',
    desc: 'Review drafts, approve or request revisions, score chapters',
    color: 'var(--gold)',
    colorSoft: 'var(--gold-soft)',
  },
  {
    key: 'hod',
    icon: BarChart3,
    title: 'Head of Dept',
    desc: 'Department analytics, institution comparison, student roster',
    color: 'var(--coral)',
    colorSoft: 'var(--coral-soft)',
  },
];

const features = [
  {
    icon: FileCheck,
    title: 'Chapter Management',
    desc: 'Upload PDF & DOCX chapters with drag-and-drop. Track versions, revisions, and review status in real time.',
  },
  {
    icon: Shield,
    title: 'Plagiarism Check',
    desc: 'Run similarity analysis on every chapter before submission. Get instant feedback on originality.',
  },
  {
    icon: Zap,
    title: 'Real-time Notifications',
    desc: 'Stay informed with instant notifications for submissions, approvals, revisions, and assignments.',
  },
  {
    icon: Globe,
    title: 'Multi-institution',
    desc: 'Built for cross-campus deployment. Each institution sees only its own data with full isolation.',
  },
  {
    icon: Lock,
    title: 'Secure Auth',
    desc: 'JWT-based authentication with bcrypt password hashing. Role-based access control for every endpoint.',
  },
  {
    icon: TrendingUp,
    title: 'Analytics Dashboard',
    desc: 'Live charts, completion rates, stage breakdowns, and cross-institution comparison for HoDs.',
  },
];

const stats = [
  { label: 'Roles', val: '3', suffix: '' },
  { label: 'Features', val: '20', suffix: '+' },
  { label: 'Uptime', val: '99.9', suffix: '%' },
  { label: 'Response', val: '<50', suffix: 'ms' },
];

function AnimatedCounter({ target, suffix = '' }) {
  const [count, setCount] = useState(0);
  const ref = useRef(null);
  const isNum = !isNaN(parseFloat(target));

  useEffect(() => {
    if (!isNum) {
      setCount(target);
      return;
    }
    const num = parseFloat(target);
    const duration = 1200;
    const steps = 40;
    const increment = num / steps;
    let current = 0;
    let step = 0;

    const timer = setInterval(() => {
      step++;
      current = Math.min(current + increment, num);
      if (Number.isInteger(num)) {
        setCount(Math.round(current));
      } else {
        setCount(current.toFixed(1));
      }
      if (step >= steps) {
        clearInterval(timer);
        setCount(num % 1 === 0 ? num : num.toFixed(1));
      }
    }, duration / steps);

    return () => clearInterval(timer);
  }, [target, isNum]);

  return (
    <span className="stat-number">
      {isNum ? count : target}{suffix}
    </span>
  );
}

export default function Landing() {
  const navigate = useNavigate();
  const sectionRefs = useRef([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
          }
        });
      },
      { threshold: 0.1 }
    );

    sectionRefs.current.forEach((ref) => {
      if (ref) observer.observe(ref);
    });

    return () => observer.disconnect();
  }, []);

  const addRef = (el) => {
    if (el && !sectionRefs.current.includes(el)) {
      sectionRefs.current.push(el);
    }
  };

  return (
    <div className="animate-fade-in">
      {/* ═══ Hero ═══ */}
      <section className="max-w-[1180px] mx-auto px-7 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center py-16 lg:py-24">
        {/* Left */}
        <div>
          <div className="flex items-center gap-2 text-xs mb-5" style={{ color: 'var(--muted)' }}>
            <span
              className="w-1.5 h-1.5 rounded-full animate-dot-pulse"
              style={{ background: 'var(--green)', boxShadow: '0 0 0 3px var(--green-soft)' }}
            />
            All systems operational — v1.0 live
          </div>

          <h1 className="font-serif font-semibold text-4xl lg:text-[3.25rem] leading-[1.15] max-w-[14ch]">
            One dissertation lifecycle,{' '}
            <em className="italic text-gradient not-italic">
              every
            </em>{' '}
            university.
          </h1>

          <p className="mt-5 max-w-[48ch] text-base leading-relaxed" style={{ color: 'var(--muted)' }}>
            ThesisAtlas replaces email threads and paper review sheets with a role-based workspace
            — built to run across institutions with live notifications, plagiarism checks, and
            auto-generated certificates.
          </p>

          <div className="flex flex-wrap gap-3 mt-8">
            <button
              onClick={() => navigate('/auth')}
              className="btn-primary gap-2"
            >
              Get started <ArrowRight size={16} />
            </button>
            <a href="#features" className="btn-ghost">
              Explore features
            </a>
          </div>

          {/* Stats */}
          <div className="flex flex-wrap gap-8 mt-10">
            {stats.map((s) => (
              <div key={s.label}>
                <b className="font-serif text-2xl block">
                  <AnimatedCounter target={s.val} suffix={s.suffix} />
                </b>
                <span className="text-xs" style={{ color: 'var(--muted)' }}>
                  {s.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right — Hero visual: Dissertation Lifecycle Visualization */}
        <div
          className="relative rounded-2xl border overflow-hidden"
          style={{
            borderColor: 'var(--border)',
            background:
              'radial-gradient(circle at 30% 20%, color-mix(in srgb, var(--teal) 10%, transparent), transparent 60%), radial-gradient(circle at 70% 80%, color-mix(in srgb, var(--gold) 8%, transparent), transparent 60%), var(--surface)',
          }}
        >
          <DissertationLifecycleViz />
        </div>
      </section>

      {/* ═══ Role cards ═══ */}
      <section
        ref={addRef}
        className="reveal max-w-[1180px] mx-auto px-7 py-16"
      >
        <h2 className="font-serif text-2xl lg:text-3xl font-semibold text-center mb-3">
          Three roles, one platform
        </h2>
        <p className="text-center text-sm mb-10 max-w-[50ch] mx-auto" style={{ color: 'var(--muted)' }}>
          Each role gets a tailored dashboard with exactly the tools they need.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {roles.map((r) => (
            <button
              key={r.key}
              onClick={() => navigate('/auth', { state: { role: r.key } })}
              className="card-glass text-left p-7 group cursor-pointer"
            >
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 transition-transform group-hover:scale-110"
                style={{ background: r.colorSoft }}
              >
                <r.icon size={22} style={{ color: r.color }} />
              </div>
              <b className="block font-serif text-lg mb-1.5">{r.title}</b>
              <span className="text-sm block leading-relaxed" style={{ color: 'var(--muted)' }}>
                {r.desc}
              </span>
              <span
                className="inline-flex items-center gap-1 text-xs font-semibold mt-4 transition-all group-hover:gap-2"
                style={{ color: r.color }}
              >
                Login as {r.title} <ArrowRight size={13} />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* ═══ Features ═══ */}
      <section
        id="features"
        ref={addRef}
        className="reveal py-16"
        style={{ background: 'var(--bg-2)' }}
      >
        <div className="max-w-[1180px] mx-auto px-7">
          <h2 className="font-serif text-2xl lg:text-3xl font-semibold text-center mb-3">
            Everything you need
          </h2>
          <p className="text-center text-sm mb-10 max-w-[55ch] mx-auto" style={{ color: 'var(--muted)' }}>
            From chapter uploads to completion certificates — a complete dissertation management toolkit.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map((f, i) => (
              <div
                key={f.title}
                ref={addRef}
                className="reveal card p-6 group"
                style={{ transitionDelay: `${i * 80}ms` }}
              >
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center mb-3 transition-transform group-hover:scale-110"
                  style={{ background: 'var(--gold-soft)' }}
                >
                  <f.icon size={18} style={{ color: 'var(--gold)' }} />
                </div>
                <b className="block font-serif text-base mb-1.5">{f.title}</b>
                <span className="text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {f.desc}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ CTA ═══ */}
      <section
        ref={addRef}
        className="reveal max-w-[1180px] mx-auto px-7 py-20"
      >
        <div
          className="card-glass p-12 lg:p-16 text-center rounded-2xl relative overflow-hidden"
        >
          {/* Decorative gradient blobs */}
          <div
            className="absolute top-0 left-0 w-48 h-48 rounded-full opacity-20 blur-3xl"
            style={{ background: 'var(--gold)' }}
          />
          <div
            className="absolute bottom-0 right-0 w-48 h-48 rounded-full opacity-20 blur-3xl"
            style={{ background: 'var(--teal)' }}
          />
          <h2 className="font-serif text-2xl lg:text-4xl font-semibold mb-4 relative z-10">
            Ready to streamline your
            <br />
            <span className="text-gradient">dissertation workflow?</span>
          </h2>
          <p className="text-sm mb-8 max-w-[45ch] mx-auto relative z-10" style={{ color: 'var(--muted)' }}>
            Create an account in under 30 seconds. No credit card required. Free for all universities.
          </p>
          <button
            onClick={() => navigate('/auth')}
            className="btn-primary text-base px-8 py-4 relative z-10"
          >
            Create your account <ArrowRight size={18} />
          </button>
        </div>
      </section>

      <Footer />
    </div>
  );
}
