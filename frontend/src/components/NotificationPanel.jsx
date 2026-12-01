import { useCallback, useEffect, useState } from 'react';
import { Bell, Check, CheckCheck, X, ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

export default function NotificationPanel({ isOpen, onClose }) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get('/notifications/');
      setNotifications(res.data);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen, fetchNotifications]);

  const markRead = async (id) => {
    try {
      await api.put(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
    } catch {
      // silent
    }
  };

  const markAllRead = async () => {
    try {
      await api.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // silent
    }
  };

  const handleClick = (n) => {
    if (!n.read) markRead(n.id);
    if (n.link) {
      navigate(n.link);
      onClose();
    }
  };

  const typeIcons = {
    chapter_submitted: '📄',
    chapter_approved: '✅',
    revision_requested: '🔄',
    guide_assigned: '👤',
    dissertation_completed: '🎉',
    plagiarism_checked: '🔍',
    system: '🔔',
  };

  const timeAgo = (dateStr) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  };

  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-50"
        onClick={onClose}
      />

      {/* Panel */}
      <div
        className="notification-panel fixed top-16 right-4 z-50 w-[380px] max-h-[520px] rounded-xl border overflow-hidden flex flex-col"
        style={{
          background: 'var(--surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3.5 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2">
            <h3 className="font-serif font-semibold text-base">Notifications</h3>
            {unreadCount > 0 && (
              <span
                className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold"
                style={{ background: 'var(--coral)', color: '#fff' }}
              >
                {unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="p-1.5 rounded-full transition-colors hover:opacity-80 text-xs font-semibold flex items-center gap-1"
                style={{ color: 'var(--teal)' }}
                title="Mark all as read"
              >
                <CheckCheck size={14} />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-full transition-colors hover:opacity-80"
              style={{ color: 'var(--muted)' }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex gap-3">
                  <div className="skeleton w-8 h-8 rounded-full flex-none" />
                  <div className="flex-1 space-y-2">
                    <div className="skeleton h-3 w-full rounded" />
                    <div className="skeleton h-3 w-2/3 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-8 text-center text-sm" style={{ color: 'var(--muted)' }}>
              <Bell size={28} className="mx-auto mb-2 opacity-30" />
              No notifications yet
            </div>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                onClick={() => handleClick(n)}
                className="w-full text-left px-5 py-3.5 flex gap-3 items-start border-b transition-colors hover:bg-[var(--surface-2)]"
                style={{
                  borderColor: 'var(--border)',
                  background: n.read ? 'transparent' : 'var(--surface-2)',
                }}
              >
                <span className="text-lg flex-none mt-0.5">
                  {typeIcons[n.type] || '🔔'}
                </span>
                <div className="flex-1 min-w-0">
                  <p
                    className={`text-sm leading-snug ${n.read ? '' : 'font-semibold'}`}
                    style={{ color: n.read ? 'var(--muted)' : 'var(--text)' }}
                  >
                    {n.message}
                  </p>
                  <span className="text-[11px] mt-1 block" style={{ color: 'var(--muted)' }}>
                    {timeAgo(n.created_at)}
                  </span>
                </div>
                {!n.read && (
                  <span
                    className="w-2 h-2 rounded-full flex-none mt-2"
                    style={{ background: 'var(--teal)' }}
                  />
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </>
  );
}
