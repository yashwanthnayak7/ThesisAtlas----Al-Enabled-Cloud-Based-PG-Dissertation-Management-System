import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import Footer from '../components/Footer';
import api from '../api';
import { User, Mail, Building2, Shield, Calendar, Save, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';

export default function Profile() {
  const { user } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [institution, setInstitution] = useState(user?.institution || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/auth/profile', { name, institution });
      toast.success('Profile updated! Changes will take effect on next login.');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const initials = (n) =>
    n?.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || '?';

  const roleLabel = user?.role === 'hod' ? 'Head of Department' : user?.role === 'guide' ? 'Guide' : 'Student';

  const joinDate = user?.created_at
    ? new Date(user.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : 'Unknown';

  return (
    <div className="min-h-screen flex flex-col">
      <div className="flex-1 max-w-[720px] mx-auto px-7 animate-fade-in w-full">
        <div className="pt-10 pb-2">
          <Link
            to={user ? `/${user.role}` : '/'}
            className="inline-flex items-center gap-1.5 text-sm mb-5 no-underline hover:opacity-80 transition-opacity"
            style={{ color: 'var(--muted)' }}
          >
            <ArrowLeft size={16} /> Back to dashboard
          </Link>
          <h2 className="font-serif text-2xl lg:text-3xl font-semibold">Your profile</h2>
          <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>
            Manage your account details
          </p>
        </div>

        {/* Profile card */}
        <div className="card p-8 mt-6 mb-6">
          <div className="flex items-center gap-5 mb-8">
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center text-xl font-bold font-serif"
              style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}
            >
              {initials(user?.name)}
            </div>
            <div>
              <h3 className="font-serif text-xl font-semibold">{user?.name}</h3>
              <div className="flex items-center gap-2 mt-1">
                <span className="badge badge-gold">{roleLabel}</span>
                <span className="badge badge-teal">{user?.institution}</span>
              </div>
            </div>
          </div>

          {/* Info grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
            <div
              className="flex items-center gap-3 p-4 rounded-xl"
              style={{ background: 'var(--surface-2)' }}
            >
              <Mail size={16} style={{ color: 'var(--muted)' }} />
              <div>
                <div className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Email</div>
                <div className="text-sm font-medium">{user?.email}</div>
              </div>
            </div>
            <div
              className="flex items-center gap-3 p-4 rounded-xl"
              style={{ background: 'var(--surface-2)' }}
            >
              <Shield size={16} style={{ color: 'var(--muted)' }} />
              <div>
                <div className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Role</div>
                <div className="text-sm font-medium">{roleLabel}</div>
              </div>
            </div>
            <div
              className="flex items-center gap-3 p-4 rounded-xl"
              style={{ background: 'var(--surface-2)' }}
            >
              <Building2 size={16} style={{ color: 'var(--muted)' }} />
              <div>
                <div className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Institution</div>
                <div className="text-sm font-medium">{user?.institution}</div>
              </div>
            </div>
            <div
              className="flex items-center gap-3 p-4 rounded-xl"
              style={{ background: 'var(--surface-2)' }}
            >
              <Calendar size={16} style={{ color: 'var(--muted)' }} />
              <div>
                <div className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Joined</div>
                <div className="text-sm font-medium">{joinDate}</div>
              </div>
            </div>
          </div>

          {/* Edit form */}
          <div
            className="border-t pt-6"
            style={{ borderColor: 'var(--border)' }}
          >
            <h4 className="font-serif font-semibold text-base mb-4">Edit profile</h4>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
                  Full name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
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
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  required
                  className="input-field"
                />
              </div>
              <button type="submit" disabled={saving} className="btn-primary">
                <Save size={16} />
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </form>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
