export function SkeletonCard({ className = '' }) {
  return (
    <div className={`card p-6 ${className}`} style={{ pointerEvents: 'none' }}>
      <div className="skeleton h-4 w-1/3 mb-4 rounded" />
      <div className="space-y-2.5">
        <div className="skeleton h-3 w-full rounded" />
        <div className="skeleton h-3 w-4/5 rounded" />
        <div className="skeleton h-3 w-2/3 rounded" />
      </div>
    </div>
  );
}

export function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 py-3">
      <div className="skeleton w-8 h-8 rounded-full flex-none" />
      <div className="flex-1 space-y-2">
        <div className="skeleton h-3 w-1/2 rounded" />
        <div className="skeleton h-3 w-1/4 rounded" />
      </div>
      <div className="skeleton h-6 w-16 rounded-full" />
    </div>
  );
}

export function SkeletonDashboard() {
  return (
    <div className="max-w-[1180px] mx-auto px-7 animate-fade-in">
      <div className="pt-10 pb-6">
        <div className="skeleton h-8 w-48 mb-3 rounded" />
        <div className="skeleton h-4 w-32 rounded" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-5">
        <SkeletonCard className="h-64" />
        <SkeletonCard className="h-96" />
      </div>
    </div>
  );
}
