import { useState, useEffect, useRef } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import api from '../api';
import toast from 'react-hot-toast';

const ROLE_COLORS = {
  student: { bg: 'var(--teal-soft)', color: 'var(--teal)' },
  guide: { bg: 'var(--gold-soft)', color: 'var(--gold)' },
  hod: { bg: 'var(--coral-soft)', color: 'var(--coral)' },
};

export default function DiscussionThread({ chapterId }) {
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const bottomRef = useRef(null);

  const fetchComments = async () => {
    try {
      const res = await api.get(`/comments/chapter/${chapterId}`);
      setComments(res.data);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (expanded && chapterId) {
      fetchComments();
    }
  }, [expanded, chapterId]);

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [comments]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setSending(true);
    try {
      await api.post(`/comments/chapter/${chapterId}`, { content: newComment });
      setNewComment('');
      await fetchComments();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to send comment');
    } finally {
      setSending(false);
    }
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

  return (
    <div className="mt-3">
      <button
        onClick={() => setExpanded(!expanded)}
        className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
        style={{ color: 'var(--teal)' }}
      >
        <MessageCircle size={13} />
        {expanded ? 'Hide discussion' : `Discussion${comments.length > 0 ? ` (${comments.length})` : ''}`}
      </button>

      {expanded && (
        <div
          className="mt-2 rounded-xl border overflow-hidden"
          style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}
        >
          <div className="max-h-[280px] overflow-y-auto p-3 space-y-2.5">
            {loading ? (
              <div className="text-xs py-4 text-center" style={{ color: 'var(--muted)' }}>Loading…</div>
            ) : comments.length === 0 ? (
              <div className="text-xs py-4 text-center" style={{ color: 'var(--muted)' }}>
                <MessageCircle size={20} className="mx-auto mb-1 opacity-30" />
                No comments yet. Start the discussion.
              </div>
            ) : (
              comments.map((c) => {
                const roleStyle = ROLE_COLORS[c.user_role] || ROLE_COLORS.student;
                return (
                  <div key={c.id} className="flex gap-2.5 items-start">
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold flex-none mt-0.5"
                      style={{ background: roleStyle.bg, color: roleStyle.color }}
                    >
                      {c.user_name?.charAt(0).toUpperCase() || '?'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold">{c.user_name}</span>
                        <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: roleStyle.color }}>
                          {c.user_role}
                        </span>
                        <span className="text-[10px]" style={{ color: 'var(--muted)' }}>{timeAgo(c.created_at)}</span>
                      </div>
                      <p className="text-sm mt-0.5 leading-relaxed" style={{ color: 'var(--text)' }}>{c.content}</p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>
          <form onSubmit={handleSend} className="flex items-center gap-2 px-3 py-2.5 border-t" style={{ borderColor: 'var(--border)' }}>
            <input
              type="text"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Write a comment…"
              className="flex-1 text-sm bg-transparent border-none outline-none"
              style={{ color: 'var(--text)' }}
            />
            <button type="submit" disabled={sending || !newComment.trim()} className="p-1.5 rounded-full transition-all hover:opacity-80 disabled:opacity-30" style={{ color: 'var(--teal)' }}>
              <Send size={15} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

