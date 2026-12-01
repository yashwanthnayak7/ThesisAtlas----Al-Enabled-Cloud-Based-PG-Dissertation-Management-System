import { Clock, AlertTriangle } from 'lucide-react';

export default function DeadlineBadge({ deadline }) {
  if (!deadline) return null;

  const deadlineDate = new Date(deadline);
  const now = new Date();
  const diff = deadlineDate - now;
  const daysLeft = Math.ceil(diff / (1000 * 60 * 60 * 24));

  const isOverdue = daysLeft < 0;
  const isUrgent = daysLeft >= 0 && daysLeft <= 3;
  const isSoon = daysLeft > 3 && daysLeft <= 7;

  let color, bg, label;
  if (isOverdue) {
    color = 'var(--coral)'; bg = 'var(--coral-soft)'; label = `Overdue by ${Math.abs(daysLeft)}d`;
  } else if (isUrgent) {
    color = 'var(--coral)'; bg = 'var(--coral-soft)'; label = daysLeft === 0 ? 'Due today' : `${daysLeft}d left`;
  } else if (isSoon) {
    color = 'var(--gold)'; bg = 'var(--gold-soft)'; label = `${daysLeft}d left`;
  } else {
    color = 'var(--teal)'; bg = 'var(--teal-soft)'; label = `${daysLeft}d left`;
  }

  const Icon = isOverdue || isUrgent ? AlertTriangle : Clock;

  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold"
      style={{ background: bg, color }}
      title={`Deadline: ${deadlineDate.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`}
    >
      <Icon size={10} />
      {label}
    </span>
  );
}

