import { useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import Footer from '../components/Footer';

const ROLES = ['student', 'guide', 'hod'];
const ROLE_COPY = {
  student: { title: 'Student', sub: 'Access your dissertation dashboard, upload chapters, and track progress.' },
  guide: { title: 'Guide', sub: 'Review student submissions, approve chapters, and provide feedback.' },
  hod: { title: 'Head of Dept', sub: 'View department analytics, student roster, and institution comparison.' },
};

export default function Auth() {
  const location = useLocation();
  const navigate = useNavigate();
  const { login, register } = useAuth();

  const [role, setRole] = useState(location.state?.role || 'student');
  const [isRegister, setIsRegister] = useState(true);
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    institution: '',
  });

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isRegister) {
        await register({ ...form, role });
      } else {
        await login(form.email, form.password);
      }
      toast.success(isRegister ? 'Account created!' : 'Welcome back!');

      const user = JSON.parse(localStorage.getItem('ta-user'));
      navigate(`/${user.role}`);
    } catch (err) {
      const msg = err.response?.data?.detail || 'Something went wrong';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <div className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[480px] animate-fade-in">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm mb-5 no-underline hover:opacity-80 transition-opacity"
            style={{ color: 'var(--muted)' }}
          >
            <ArrowLeft size={16} /> Back to home
          </Link>

          <div className="card p-8">
            {/* Role tabs */}
            <div
              className="flex gap-1 p-1 rounded-full mb-6"
              style={{ background: 'var(--surface-2)' }}
            >
              {ROLES.map((r) => (
                <button
                  key={r}
                  onClick={() => setRole(r)}
                  className="flex-1 py-2.5 px-2 rounded-full font-semibold text-sm transition-all"
                  style={{
                    background: role === r ? 'var(--text)' : 'transparent',
                    color: role === r ? 'var(--bg)' : 'var(--muted)',
                  }}
                >
                  {ROLE_COPY[r].title}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 mb-1">
              <Sparkles size={18} style={{ color: 'var(--gold)' }} />
              <h2 className="font-serif text-2xl font-semibold">
                {isRegister ? 'Create account' : 'Welcome back'}
              </h2>
            </div>
            <p className="text-sm mb-6" style={{ color: 'var(--muted)' }}>
              {ROLE_COPY[role].sub}
            </p>

            {/* Toggle Login/Register */}
            <div className="flex gap-4 mb-6 text-sm">
              <button
                onClick={() => setIsRegister(true)}
                className="pb-1 font-semibold border-b-2 transition-colors"
                style={{
                  borderColor: isRegister ? 'var(--gold)' : 'transparent',
                  color: isRegister ? 'var(--text)' : 'var(--muted)',
                }}
              >
                Register
              </button>
              <button
                onClick={() => setIsRegister(false)}
                className="pb-1 font-semibold border-b-2 transition-colors"
                style={{
                  borderColor: !isRegister ? 'var(--gold)' : 'transparent',
                  color: !isRegister ? 'var(--text)' : 'var(--muted)',
                }}
              >
                Login
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {isRegister && (
                <>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
                      Full name
                    </label>
                    <input
                      type="text"
                      name="name"
                      value={form.name}
                      onChange={handleChange}
                      placeholder="Your name"
                      required
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
                      Institution
                    </label>
                    <input
                      type="text"
                      name="institution"
                      value={form.institution}
                      onChange={handleChange}
                      placeholder="e.g. your university"
                      required
                      className="input-field"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
                  Email
                </label>
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="you@example.edu"
                  required
                  className="input-field"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
                  Password
                </label>
                <input
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  required
                  minLength={4}
                  className="input-field"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full justify-center mt-2"
              >
                {loading ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
              </button>
            </form>

            <p className="text-xs text-center mt-5 leading-relaxed" style={{ color: 'var(--muted)' }}>
              {isRegister ? 'Already have an account? ' : "Don't have an account? "}
              <button
                onClick={() => setIsRegister(!isRegister)}
                className="font-semibold bg-transparent border-none cursor-pointer"
                style={{ color: 'var(--teal)' }}
              >
                {isRegister ? 'Sign in' : 'Register'}
              </button>
            </p>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
