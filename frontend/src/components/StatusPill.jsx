export default function StatusPill({ status }) {
  const classMap = {
    Submitted: 'status-submitted',
    'Under Review': 'status-under-review',
    'Revision Needed': 'status-revision-needed',
    Approved: 'status-approved',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${
        classMap[status] || ''
      }`}
    >
      {status}
    </span>
  );
}
