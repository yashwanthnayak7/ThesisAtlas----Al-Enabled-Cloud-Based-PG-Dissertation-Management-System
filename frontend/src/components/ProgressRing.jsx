export default function ProgressRing({ percent = 0, size = 100, strokeWidth = 8, label = '' }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percent / 100) * circumference;

  const getColor = () => {
    if (percent >= 80) return 'var(--green)';
    if (percent >= 50) return 'var(--gold)';
    if (percent >= 25) return 'var(--coral)';
    return 'var(--muted)';
  };

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg className="progress-ring -rotate-90" width={size} height={size}>
        {/* Background track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border)"
          strokeWidth={strokeWidth}
        />
        {/* Progress arc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={getColor()}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-serif font-bold text-lg" style={{ color: getColor() }}>
          {Math.round(percent)}%
        </span>
        {label && (
          <span className="text-[10px] font-semibold" style={{ color: 'var(--muted)' }}>
            {label}
          </span>
        )}
      </div>
    </div>
  );
}
