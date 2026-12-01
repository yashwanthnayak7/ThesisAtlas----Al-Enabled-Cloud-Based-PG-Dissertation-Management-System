const STAGES = ['Submitted', 'Under Review', 'Revision Needed', 'Approved'];

const DESCRIPTIONS = {
  Submitted: 'Draft uploaded, awaiting guide review',
  'Under Review': 'Guide is reading and scoring the chapter',
  'Revision Needed': 'Changes requested — resubmit when ready',
  Approved: 'Signed off, moves to the next chapter',
};

export default function Pipeline({ chapters = [] }) {
  // Determine the current overall stage
  const getCurrentStage = () => {
    if (!chapters.length) return null;
    const hasRevision = chapters.some((c) => c.status === 'Revision Needed');
    if (hasRevision) return 'Revision Needed';
    const minIdx = Math.min(...chapters.map((c) => STAGES.indexOf(c.status)));
    return STAGES[minIdx];
  };

  const currentStage = getCurrentStage();
  const currentIdx = currentStage ? STAGES.indexOf(currentStage) : -1;

  // Count chapters per status
  const statusCounts = {};
  chapters.forEach((c) => {
    statusCounts[c.status] = (statusCounts[c.status] || 0) + 1;
  });

  if (!chapters.length) {
    return (
      <div className="card p-6">
        <h3 className="font-serif text-lg font-semibold mb-4">Pipeline Status</h3>
        <p className="text-sm" style={{ color: 'var(--muted)' }}>
          No drafts uploaded yet — upload your first chapter to see the pipeline.
        </p>
      </div>
    );
  }

  return (
    <div className="card p-6">
      <h3 className="font-serif text-lg font-semibold mb-5">Pipeline Status</h3>
      <div className="space-y-0">
        {STAGES.map((stage, idx) => {
          const isDone = idx < currentIdx;
          const isCurrent = idx === currentIdx;
          const count = statusCounts[stage] || 0;

          return (
            <div key={stage} className="flex gap-3 pb-5 relative group">
              {/* Connector line */}
              {idx < STAGES.length - 1 && (
                <div
                  className="absolute left-[9px] top-[22px] bottom-0 w-[1px] transition-colors duration-300"
                  style={{
                    background: isDone ? 'var(--green)' : 'var(--border)',
                  }}
                />
              )}

              {/* Dot */}
              <div
                className="w-5 h-5 rounded-full border-2 flex-none mt-0.5 z-10 transition-all duration-300"
                style={{
                  background: isDone
                    ? 'var(--green)'
                    : isCurrent
                    ? 'var(--gold)'
                    : 'var(--surface)',
                  borderColor: isDone
                    ? 'var(--green)'
                    : isCurrent
                    ? 'var(--gold)'
                    : 'var(--border)',
                  boxShadow: isCurrent ? '0 0 0 4px var(--gold-soft)' : 'none',
                }}
              />

              {/* Text */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <b className="text-sm">{stage}</b>
                  {count > 0 && (
                    <span
                      className="badge text-[0.65rem]"
                      style={{
                        background:
                          stage === 'Revision Needed'
                            ? 'var(--coral-soft)'
                            : stage === 'Approved'
                            ? 'var(--green-soft)'
                            : 'var(--gold-soft)',
                        color:
                          stage === 'Revision Needed'
                            ? 'var(--coral)'
                            : stage === 'Approved'
                            ? 'var(--green)'
                            : 'var(--gold)',
                      }}
                    >
                      {count} ch.
                    </span>
                  )}
                </div>
                <span className="text-xs" style={{ color: 'var(--muted)' }}>
                  {DESCRIPTIONS[stage]}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
