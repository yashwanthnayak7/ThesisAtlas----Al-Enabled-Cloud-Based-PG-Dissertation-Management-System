import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Sun, Moon, LogOut, Bell, User } from 'lucide-react';
import NotificationPanel from './NotificationPanel';
import api from '../api';

export default function Topbar() {
  const { user, logout } = useAuth();
  const { dark, toggle } = useTheme();
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (user) {
      const fetchCount = async () => {
        try {
          const res = await api.get('/notifications/unread-count');
          setUnreadCount(res.data.count);
        } catch {
          // silent
        }
      };
      fetchCount();
      const interval = setInterval(fetchCount, 30000); // poll every 30s
      return () => clearInterval(interval);
    }
  }, [user]);

  const initials = (name) =>
    name?.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || '?';

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <>
      <header
        className="sticky top-0 z-40 flex items-center justify-between px-7 py-4 border-b"
        style={{
          background: 'var(--surface-glass)',
          backdropFilter: 'blur(16px) saturate(1.4)',
          WebkitBackdropFilter: 'blur(16px) saturate(1.4)',
          borderColor: 'var(--border)',
        }}
      >
        {/* Brand */}
        <Link to={user ? `/${user.role}` : '/'} className="flex items-center gap-2.5 no-underline">
          <svg className="w-8 h-8 flex-none" viewBox="0 0 32 32" fill="none">
            <circle cx="16" cy="16" r="15" stroke="var(--gold)" strokeWidth="1.4" />
            <circle cx="16" cy="9" r="2.4" fill="var(--gold)" />
            <circle cx="9" cy="20" r="2.4" fill="var(--teal)" />
            <circle cx="23" cy="20" r="2.4" fill="var(--teal)" />
            <path d="M16 11.2L9.8 18M16 11.2L22.2 18M9.8 19.6L22.2 19.6" stroke="var(--border)" strokeWidth="1" />
          </svg>
          <span className="font-serif font-semibold text-lg" style={{ color: 'var(--text)' }}>
            Thesis<span style={{ color: 'var(--gold)' }}>Atlas</span>
          </span>
        </Link>

        {/* Right side */}
        <div className="flex items-center gap-2.5">
          {user && (
            <>
              {/* Notification bell */}
              <button
                onClick={() => setNotifOpen(!notifOpen)}
                className="relative w-9 h-9 rounded-full border flex items-center justify-center transition-all hover:-translate-y-0.5"
                style={{
                  borderColor: 'var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                }}
                title="Notifications"
              >
                <Bell size={17} />
                {unreadCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 w-4.5 h-4.5 min-w-[18px] rounded-full flex items-center justify-center text-[10px] font-bold"
                    style={{ background: 'var(--coral)', color: '#fff' }}
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {/* Profile + User info */}
              <div
                className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-full text-sm border"
                style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
              >
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-serif"
                  style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}
                >
                  {initials(user.name)}
                </span>
                <span className="hidden sm:inline" style={{ color: 'var(--text)' }}>{user.name}</span>
                <span
                  className="text-[0.68rem] font-bold uppercase tracking-wide"
                  style={{ color: 'var(--gold)' }}
                >
                  {user.role}
                </span>
                <button
                  onClick={() => navigate('/profile')}
                  className="p-1.5 rounded-full transition-colors hover:opacity-80"
                  style={{ color: 'var(--muted)' }}
                  title="Profile"
                >
                  <User size={14} />
                </button>
                <button
                  onClick={handleLogout}
                  className="p-1.5 rounded-full transition-colors hover:opacity-80"
                  style={{ color: 'var(--muted)' }}
                  title="Log out"
                >
                  <LogOut size={15} />
                </button>
              </div>
            </>
          )}
          <button
            onClick={toggle}
            className="w-9 h-9 rounded-full border flex items-center justify-center transition-all hover:-translate-y-0.5"
            style={{
              borderColor: 'var(--border)',
              background: 'var(--surface)',
              color: 'var(--text)',
            }}
            title="Toggle theme"
          >
            {dark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </header>

      {/* Notification Panel */}
      <NotificationPanel
        isOpen={notifOpen}
        onClose={() => {
          setNotifOpen(false);
          // Refresh unread count
          if (user) {
            api.get('/notifications/unread-count')
              .then((res) => setUnreadCount(res.data.count))
              .catch(() => {});
          }
        }}
      />
    </>
  );
}
