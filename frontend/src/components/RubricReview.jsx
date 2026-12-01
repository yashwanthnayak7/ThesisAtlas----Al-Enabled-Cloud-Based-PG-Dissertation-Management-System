import { useState } from 'react';
import { Star, ChevronDown, ChevronUp } from 'lucide-react';

const DEFAULT_RUBRICS = [
  { criterion: 'Literature Review', maxScore: 10 },
  { criterion: 'Methodology', maxScore: 10 },
  { criterion: 'Originality', maxScore: 10 },
  { criterion: 'Writing Quality', maxScore: 10 },
  { criterion: 'Technical Depth', maxScore: 10 },
];

export default function RubricReview({ onScoresChange, initialScores = [] }) {
  const [expanded, setExpanded] = useState(false);
  const [scores, setScores] = useState(() => {
    if (initialScores.length > 0) {
      return initialScores.map((s) => ({ criterion: s.criterion, score: s.score, max_score: s.max_score || 10 }));
    }
    return DEFAULT_RUBRICS.map((r) => ({ criterion: r.criterion, score: 7, max_score: r.maxScore }));
  });

  const updateScore = (idx, value) => {
    const updated = [...scores];
    updated[idx] = { ...updated[idx], score: parseFloat(value) };
    setScores(updated);
    onScoresChange?.(updated);
  };

  const avgScore = scores.length > 0
    ? (scores.reduce((sum, s) => sum + s.score, 0) / scores.length).toFixed(1)
    : '0.0';

  return (
    <div className="mt-3">
      <button
        onClick={() => { setExpanded(!expanded); if (!expanded) onScoresChange?.(scores); }}
        className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
        style={{ color: 'var(--gold)' }}
      >
        <Star size={13} />
        {expanded ? 'Hide rubric scoring' : 'Use rubric scoring'}
        {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
      </button>

      {expanded && (
        <div className="mt-3 p-4 rounded-xl border space-y-3" style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Multi-criteria evaluation</span>
            <span className="font-serif font-semibold text-sm">Avg: <span style={{ color: 'var(--gold)' }}>{avgScore}</span>/10</span>
          </div>
          {scores.map((s, idx) => (
            <div key={s.criterion} className="flex items-center gap-3">
              <span className="text-xs font-medium min-w-[120px]" style={{ color: 'var(--text)' }}>{s.criterion}</span>
              <input type="range" min={0} max={s.max_score} step={0.5} value={s.score} onChange={(e) => updateScore(idx, e.target.value)} className="flex-1" style={{ accentColor: 'var(--gold)' }} />
              <span className="font-serif font-semibold text-sm min-w-[34px] text-right">{s.score}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

