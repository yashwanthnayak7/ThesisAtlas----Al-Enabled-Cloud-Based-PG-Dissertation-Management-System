import { useEffect, useRef, useState, useMemo } from 'react';

/**
 * DissertationLifecycleViz
 * ────────────────────────
 * A meaningful hero visualization that shows:
 * 1. An organizational graph: university → departments → students/supervisors
 * 2. A dissertation packet animating through lifecycle stages
 *
 * Pure SVG — no extra dependencies.
 * Respects prefers-reduced-motion.
 */

/* ─── Stage definitions ───────────────────────────────────────── */
const STAGES = [
  { id: 'proposal',    label: 'Proposal Submitted',  color: 'var(--teal)',   short: 'Proposal' },
  { id: 'review',      label: 'Supervisor Review',   color: 'var(--gold)',   short: 'Review' },
  { id: 'revision',    label: 'Revisions',           color: 'var(--coral)',  short: 'Revisions' },
  { id: 'plagiarism',  label: 'Plagiarism Check',    color: 'var(--purple)', short: 'Plagiarism' },
  { id: 'approved',    label: 'Final Approval',      color: 'var(--green)',  short: 'Approved' },
  { id: 'certificate', label: 'Certificate Issued',  color: 'var(--gold)',   short: 'Certificate' },
];

/* ─── Org-graph node positions (hub-and-spoke) ─────────────────── */
const HUB = { x: 200, y: 110, r: 26 };

const DEPT_NODES = [
  { x: 90,  y: 60,  label: 'Dept A',     color: 'var(--teal)' },
  { x: 310, y: 60,  label: 'Dept B',     color: 'var(--gold)' },
  { x: 90,  y: 165, label: 'Dept C',     color: 'var(--coral)' },
];

const ROLE_NODES = [
  { x: 48,  y: 112, label: 'Student',    color: 'var(--teal)',  icon: 'S' },
  { x: 352, y: 112, label: 'Supervisor', color: 'var(--gold)',  icon: 'G' },
  { x: 200, y: 28,  label: 'HoD',        color: 'var(--coral)', icon: 'H' },
  { x: 352, y: 165, label: 'Student',    color: 'var(--teal)',  icon: 'S' },
  { x: 48,  y: 165, label: 'Supervisor', color: 'var(--gold)',  icon: 'G' },
];

/* ─── Pipeline stage positions (arc below the hub) ──────────────── */
function getStagePositions(count) {
  const positions = [];
  const startX = 44;
  const endX = 356;
  const y = 265;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    positions.push({
      x: startX + t * (endX - startX),
      y: y + Math.sin(t * Math.PI) * 22,
    });
  }
  return positions;
}

/* ─── Animated "document packet" that moves along the pipeline ─── */
function useAnimatedStage(stageCount, reducedMotion) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [progress, setProgress] = useState(0); // 0..1 between current and next

  useEffect(() => {
    if (reducedMotion) {
      setActiveIdx(0);
      setProgress(0);
      return;
    }

    let raf;
    let start = performance.now();
    const stageDuration = 2200; // ms per stage

    function tick(now) {
      const elapsed = now - start;
      const totalCycleDuration = stageDuration * stageCount;
      const cycleTime = elapsed % totalCycleDuration;
      const rawIdx = cycleTime / stageDuration;
      const idx = Math.floor(rawIdx);
      const p = rawIdx - idx;

      setActiveIdx(idx % stageCount);
      setProgress(p);
      raf = requestAnimationFrame(tick);
    }

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stageCount, reducedMotion]);

  return { activeIdx, progress };
}

/* ─── Small pulsing circle ──────────────────────────────────────── */
function PulsingDot({ cx, cy, r, color, delay = 0, reducedMotion }) {
  return (
    <circle
      cx={cx}
      cy={cy}
      r={r}
      fill={color}
      opacity={0.85}
      style={
        reducedMotion
          ? {}
          : {
              animation: `lifecycle-pulse 3s ease-in-out ${delay}s infinite`,
            }
      }
    />
  );
}

/* ─── Main component ────────────────────────────────────────────── */
export default function DissertationLifecycleViz() {
  const containerRef = useRef(null);
  const reducedMotion = useMemo(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  );

  const stagePositions = useMemo(() => getStagePositions(STAGES.length), []);
  const { activeIdx, progress } = useAnimatedStage(STAGES.length, reducedMotion);

  // Compute document packet position (lerp between stages)
  const nextIdx = (activeIdx + 1) % STAGES.length;
  const packetX =
    stagePositions[activeIdx].x +
    (stagePositions[nextIdx].x - stagePositions[activeIdx].x) * Math.min(progress * 1.2, 1);
  const packetY =
    stagePositions[activeIdx].y +
    (stagePositions[nextIdx].y - stagePositions[activeIdx].y) * Math.min(progress * 1.2, 1);

  return (
    <div
      ref={containerRef}
      className="lifecycle-viz-container"
      role="img"
      aria-label="Dissertation lifecycle visualization showing a university hub connected to departments, students, and supervisors. A dissertation document moves through six stages: Proposal Submitted, Supervisor Review, Revisions, Plagiarism Check, Final Approval, and Certificate Issued."
    >
      <svg
        viewBox="0 0 400 330"
        fill="none"
        className="lifecycle-viz-svg"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Subtle glow filter */}
          <filter id="glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* Soft shadow for document */}
          <filter id="docShadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="rgba(0,0,0,0.4)" />
          </filter>

          {/* Gradient for pipeline path */}
          <linearGradient id="pipelineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--teal)" stopOpacity="0.7" />
            <stop offset="50%" stopColor="var(--gold)" stopOpacity="0.5" />
            <stop offset="100%" stopColor="var(--green)" stopOpacity="0.7" />
          </linearGradient>
        </defs>

        {/* ── Connection lines from hub to departments ────────── */}
        {DEPT_NODES.map((d, i) => (
          <line
            key={`hub-dept-${i}`}
            x1={HUB.x}
            y1={HUB.y}
            x2={d.x}
            y2={d.y}
            stroke="var(--border)"
            strokeWidth="1"
            opacity="0.5"
            strokeDasharray="4 3"
          />
        ))}

        {/* ── Connection lines from departments to role nodes ── */}
        {ROLE_NODES.map((r, i) => {
          // Find closest dept
          let closest = DEPT_NODES[0];
          let minDist = Infinity;
          DEPT_NODES.forEach((d) => {
            const dist = Math.hypot(d.x - r.x, d.y - r.y);
            if (dist < minDist) {
              minDist = dist;
              closest = d;
            }
          });
          return (
            <line
              key={`dept-role-${i}`}
              x1={closest.x}
              y1={closest.y}
              x2={r.x}
              y2={r.y}
              stroke="var(--border)"
              strokeWidth="0.7"
              opacity="0.35"
              strokeDasharray="3 4"
            />
          );
        })}

        {/* ── Connection from hub down to pipeline ────────────── */}
        <path
          d={`M${HUB.x},${HUB.y + HUB.r} Q${HUB.x},${(HUB.y + HUB.r + stagePositions[0].y) / 2} ${stagePositions[0].x},${stagePositions[0].y - 18}`}
          stroke="var(--border)"
          strokeWidth="1"
          opacity="0.4"
          fill="none"
          strokeDasharray="4 4"
        />
        <path
          d={`M${HUB.x},${HUB.y + HUB.r} Q${HUB.x},${(HUB.y + HUB.r + stagePositions[STAGES.length - 1].y) / 2} ${stagePositions[STAGES.length - 1].x},${stagePositions[STAGES.length - 1].y - 18}`}
          stroke="var(--border)"
          strokeWidth="1"
          opacity="0.4"
          fill="none"
          strokeDasharray="4 4"
        />

        {/* ── Pipeline path connecting stages ─────────────────── */}
        <path
          d={stagePositions
            .map((p, i) => (i === 0 ? `M${p.x},${p.y}` : `L${p.x},${p.y}`))
            .join(' ')}
          stroke="url(#pipelineGrad)"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* ── Stage dots ──────────────────────────────────────── */}
        {stagePositions.map((p, i) => {
          const stage = STAGES[i];
          const isActive = i === activeIdx;
          const isPast = i < activeIdx;
          return (
            <g key={stage.id}>
              {/* Glow ring for active stage */}
              {isActive && !reducedMotion && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={14}
                  fill="none"
                  stroke={stage.color}
                  strokeWidth="1.5"
                  opacity="0.4"
                  style={{ animation: 'lifecycle-ring-pulse 2s ease-in-out infinite' }}
                />
              )}

              {/* Stage circle */}
              <circle
                cx={p.x}
                cy={p.y}
                r={isActive ? 9 : 7}
                fill={isPast || isActive ? stage.color : 'var(--surface-2)'}
                stroke={stage.color}
                strokeWidth={isActive ? 2 : 1.2}
                opacity={isPast || isActive ? 1 : 0.5}
                style={{ transition: 'r 0.3s ease, opacity 0.3s ease' }}
              />

              {/* Check mark for completed stages */}
              {isPast && (
                <text
                  x={p.x}
                  y={p.y + 1}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="var(--bg)"
                  fontSize="8"
                  fontWeight="700"
                  fontFamily="IBM Plex Sans, sans-serif"
                >
                  ✓
                </text>
              )}

              {/* Stage label */}
              <text
                x={p.x}
                y={p.y + 22}
                textAnchor="middle"
                fill={isActive ? stage.color : 'var(--muted)'}
                fontSize="7.5"
                fontFamily="IBM Plex Sans, sans-serif"
                fontWeight={isActive ? '600' : '400'}
                opacity={isActive ? 1 : 0.7}
                style={{ transition: 'fill 0.3s ease, opacity 0.3s ease' }}
              >
                {stage.short}
              </text>
            </g>
          );
        })}

        {/* ── Animated document packet ────────────────────────── */}
        {!reducedMotion && (
          <g filter="url(#docShadow)" style={{ transition: 'transform 0.1s linear' }}>
            {/* Document body */}
            <rect
              x={packetX - 7}
              y={packetY - 16}
              width="14"
              height="17"
              rx="2"
              fill="var(--surface)"
              stroke={STAGES[activeIdx].color}
              strokeWidth="1.2"
            />
            {/* Document lines */}
            <line
              x1={packetX - 4}
              y1={packetY - 11}
              x2={packetX + 4}
              y2={packetY - 11}
              stroke={STAGES[activeIdx].color}
              strokeWidth="0.8"
              opacity="0.6"
            />
            <line
              x1={packetX - 4}
              y1={packetY - 8}
              x2={packetX + 3}
              y2={packetY - 8}
              stroke={STAGES[activeIdx].color}
              strokeWidth="0.8"
              opacity="0.4"
            />
            <line
              x1={packetX - 4}
              y1={packetY - 5}
              x2={packetX + 4}
              y2={packetY - 5}
              stroke={STAGES[activeIdx].color}
              strokeWidth="0.8"
              opacity="0.3"
            />
          </g>
        )}

        {/* ── Hub (University) ─────────────────────────────────── */}
        <circle
          cx={HUB.x}
          cy={HUB.y}
          r={HUB.r}
          fill="var(--surface)"
          stroke="var(--gold)"
          strokeWidth="1.8"
          filter="url(#glow)"
        />
        <text
          x={HUB.x}
          y={HUB.y - 3}
          textAnchor="middle"
          fill="var(--gold)"
          fontSize="16"
          fontFamily="IBM Plex Sans, sans-serif"
        >
          🎓
        </text>
        <text
          x={HUB.x}
          y={HUB.y + 12}
          textAnchor="middle"
          fill="var(--text)"
          fontSize="6.5"
          fontWeight="600"
          fontFamily="IBM Plex Sans, sans-serif"
        >
          University
        </text>

        {/* ── Department nodes ─────────────────────────────────── */}
        {DEPT_NODES.map((d, i) => (
          <g key={`dept-${i}`}>
            <PulsingDot
              cx={d.x}
              cy={d.y}
              r={13}
              color="var(--surface)"
              delay={i * 0.6}
              reducedMotion={reducedMotion}
            />
            <circle
              cx={d.x}
              cy={d.y}
              r={13}
              fill="none"
              stroke={d.color}
              strokeWidth="1.2"
              opacity="0.7"
            />
            <text
              x={d.x}
              y={d.y + 1}
              textAnchor="middle"
              dominantBaseline="central"
              fill={d.color}
              fontSize="7"
              fontWeight="600"
              fontFamily="IBM Plex Sans, sans-serif"
            >
              {d.label}
            </text>
          </g>
        ))}

        {/* ── Role nodes (students, supervisors, HoD) ──────────── */}
        {ROLE_NODES.map((r, i) => (
          <g key={`role-${i}`}>
            <circle
              cx={r.x}
              cy={r.y}
              r={10}
              fill="var(--surface)"
              stroke={r.color}
              strokeWidth="1"
              opacity="0.8"
            />
            <text
              x={r.x}
              y={r.y + 1}
              textAnchor="middle"
              dominantBaseline="central"
              fill={r.color}
              fontSize="8"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
            >
              {r.icon}
            </text>
            <text
              x={r.x}
              y={r.y + 20}
              textAnchor="middle"
              fill="var(--muted)"
              fontSize="6"
              fontFamily="IBM Plex Sans, sans-serif"
              opacity="0.7"
            >
              {r.label}
            </text>
          </g>
        ))}

        {/* ── "Lifecycle" section label ─────────────────────────── */}
        <text
          x={200}
          y={240}
          textAnchor="middle"
          fill="var(--muted)"
          fontSize="7"
          fontFamily="IBM Plex Sans, sans-serif"
          fontWeight="500"
          letterSpacing="1.5"
          opacity="0.5"
        >
          DISSERTATION LIFECYCLE
        </text>
      </svg>

      {/* ── Active stage indicator card ─────────────────────────── */}
      <div className="lifecycle-stage-card">
        <span
          className="lifecycle-stage-dot"
          style={{ background: STAGES[activeIdx].color }}
        />
        <span className="lifecycle-stage-label">
          {STAGES[activeIdx].label}
        </span>
        <span className="lifecycle-stage-count">
          {activeIdx + 1}/{STAGES.length}
        </span>
      </div>
    </div>
  );
}
