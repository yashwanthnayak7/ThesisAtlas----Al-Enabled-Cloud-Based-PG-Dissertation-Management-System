import { useState, useRef, useEffect, useMemo } from 'react';
import { X, AlertTriangle, CheckCircle2, Shield, ExternalLink, ChevronDown, ChevronUp } from 'lucide-react';

/**
 * PlagiarismReportModal
 * ─────────────────────
 * A full-screen modal that displays the extracted document text with
 * color-coded highlights for each flagged passage. Each highlight is
 * clickable and links to a detail card showing similarity % and source.
 */

const HIGHLIGHT_COLORS = [
  { bg: 'rgba(226, 131, 111, 0.25)', border: 'var(--coral)',  solid: 'var(--coral)' },
  { bg: 'rgba(217, 180, 74, 0.25)',  border: 'var(--gold)',   solid: 'var(--gold)' },
  { bg: 'rgba(162, 155, 254, 0.25)', border: 'var(--purple)', solid: 'var(--purple)' },
  { bg: 'rgba(85, 214, 200, 0.20)',  border: 'var(--teal)',   solid: 'var(--teal)' },
  { bg: 'rgba(111, 203, 147, 0.20)', border: 'var(--green)',  solid: 'var(--green)' },
];

function getHighlightColor(index) {
  return HIGHLIGHT_COLORS[index % HIGHLIGHT_COLORS.length];
}

function getSeverityInfo(score) {
  if (score < 15) return { label: 'Clean', icon: CheckCircle2, color: 'var(--green)' };
  if (score < 30) return { label: 'Warning', icon: AlertTriangle, color: 'var(--gold)' };
  return { label: 'Flagged', icon: AlertTriangle, color: 'var(--coral)' };
}

/**
 * Builds an array of text segments, interleaving plain text and highlighted spans.
 * Highlights are sorted by start position and cannot overlap.
 */
function buildSegments(text, highlights) {
  if (!highlights || highlights.length === 0) {
    return [{ type: 'plain', text }];
  }

  // Sort highlights by start position, remove overlaps
  const sorted = [...highlights]
    .sort((a, b) => a.start - b.start)
    .reduce((acc, h) => {
      const last = acc[acc.length - 1];
      if (last && h.start < last.end) return acc; // skip overlapping
      return [...acc, h];
    }, []);

  const segments = [];
  let cursor = 0;

  sorted.forEach((h, i) => {
    if (h.start > cursor) {
      segments.push({ type: 'plain', text: text.slice(cursor, h.start) });
    }
    segments.push({
      type: 'highlight',
      text: text.slice(h.start, h.end),
      index: i,
      highlight: h,
    });
    cursor = h.end;
  });

  if (cursor < text.length) {
    segments.push({ type: 'plain', text: text.slice(cursor) });
  }

  return segments;
}

export default function PlagiarismReportModal({ data, onClose, chapterTitle }) {
  const [activeHighlight, setActiveHighlight] = useState(null);
  const [showAllSources, setShowAllSources] = useState(false);
  const textRef = useRef(null);
  const highlightRefs = useRef({});

  const { plagiarism_score, status, highlights, document_text } = data;
  const severity = getSeverityInfo(plagiarism_score);
  const SeverityIcon = severity.icon;

  const segments = useMemo(
    () => buildSegments(document_text, highlights),
    [document_text, highlights]
  );

  // Scroll to active highlight
  useEffect(() => {
    if (activeHighlight !== null && highlightRefs.current[activeHighlight]) {
      highlightRefs.current[activeHighlight].scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeHighlight]);

  // Close on Escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const displayedSources = showAllSources ? highlights : highlights.slice(0, 4);

  return (
    <div className="plagiarism-modal-overlay" onClick={onClose}>
      <div
        className="plagiarism-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Plagiarism Report"
      >
        {/* ── Header ─────────────────────────────────────── */}
        <div className="plagiarism-modal-header">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: severity.color + '22' }}
            >
              <SeverityIcon size={20} style={{ color: severity.color }} />
            </div>
            <div>
              <h3 className="font-serif text-lg font-semibold" style={{ color: 'var(--text)' }}>
                Plagiarism Report
              </h3>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                {chapterTitle || 'Chapter'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Score badge */}
            <div className="flex items-center gap-2">
              <span
                className="text-2xl font-serif font-bold"
                style={{ color: severity.color }}
              >
                {plagiarism_score}%
              </span>
              <span
                className="badge text-xs"
                style={{
                  background: severity.color + '22',
                  color: severity.color,
                }}
              >
                {severity.label}
              </span>
            </div>

            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--surface-2)] transition-colors"
              aria-label="Close"
            >
              <X size={18} style={{ color: 'var(--muted)' }} />
            </button>
          </div>
        </div>

        {/* ── Body ──────────────────────────────────────── */}
        <div className="plagiarism-modal-body">
          {/* Left: Document text with highlights */}
          <div className="plagiarism-text-panel" ref={textRef}>
            <div className="plagiarism-text-header">
              <Shield size={14} style={{ color: 'var(--muted)' }} />
              <span>Document Text</span>
              <span className="text-xs ml-auto" style={{ color: 'var(--muted)' }}>
                {highlights.length} passage{highlights.length !== 1 ? 's' : ''} flagged
              </span>
            </div>
            <div className="plagiarism-text-content">
              {document_text ? (
                segments.map((seg, i) => {
                  if (seg.type === 'plain') {
                    return <span key={i}>{seg.text}</span>;
                  }
                  const color = getHighlightColor(seg.index);
                  const isActive = activeHighlight === seg.index;
                  return (
                    <mark
                      key={i}
                      ref={(el) => { highlightRefs.current[seg.index] = el; }}
                      className={`plagiarism-highlight ${isActive ? 'active' : ''}`}
                      style={{
                        '--hl-bg': color.bg,
                        '--hl-border': color.border,
                        '--hl-solid': color.solid,
                      }}
                      onClick={() => setActiveHighlight(
                        activeHighlight === seg.index ? null : seg.index
                      )}
                      title={`${seg.highlight.similarity}% match — ${seg.highlight.source}`}
                    >
                      {seg.text}
                      <span className="plagiarism-highlight-badge">
                        {seg.highlight.similarity}%
                      </span>
                    </mark>
                  );
                })
              ) : (
                <p style={{ color: 'var(--muted)' }}>
                  Could not extract text from the uploaded file.
                  The file may be an image-based PDF or corrupted.
                </p>
              )}
            </div>
          </div>

          {/* Right: Source list */}
          <div className="plagiarism-sources-panel">
            <div className="plagiarism-text-header">
              <ExternalLink size={14} style={{ color: 'var(--muted)' }} />
              <span>Matched Sources</span>
            </div>

            {highlights.length === 0 ? (
              <div className="p-4 text-sm text-center" style={{ color: 'var(--muted)' }}>
                <CheckCircle2 size={24} className="mx-auto mb-2" style={{ color: 'var(--green)' }} />
                No flagged passages found.
              </div>
            ) : (
              <div className="plagiarism-source-list">
                {displayedSources.map((h, i) => {
                  const color = getHighlightColor(i);
                  const isActive = activeHighlight === i;
                  return (
                    <button
                      key={i}
                      className={`plagiarism-source-card ${isActive ? 'active' : ''}`}
                      style={{ '--src-color': color.solid }}
                      onClick={() => setActiveHighlight(isActive ? null : i)}
                    >
                      <div className="flex items-start gap-2">
                        <span
                          className="plagiarism-source-dot"
                          style={{ background: color.solid }}
                        />
                        <div className="flex-1 min-w-0 text-left">
                          <p className="text-xs font-semibold mb-1" style={{ color: color.solid }}>
                            {h.similarity}% match
                          </p>
                          <p className="text-xs mb-1.5" style={{ color: 'var(--muted)' }}>
                            {h.source}
                          </p>
                          <p
                            className="text-xs leading-relaxed"
                            style={{
                              color: 'var(--text)',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                          >
                            "{h.text.slice(0, 120)}{h.text.length > 120 ? '…' : ''}"
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}

                {highlights.length > 4 && (
                  <button
                    onClick={() => setShowAllSources(!showAllSources)}
                    className="flex items-center gap-1 mx-auto text-xs font-semibold py-2"
                    style={{ color: 'var(--teal)' }}
                  >
                    {showAllSources ? (
                      <>Show less <ChevronUp size={14} /></>
                    ) : (
                      <>Show {highlights.length - 4} more <ChevronDown size={14} /></>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Legend */}
            <div className="plagiarism-legend">
              <p className="text-xs font-semibold mb-2" style={{ color: 'var(--text)' }}>
                How to read
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs" style={{ color: 'var(--muted)' }}>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded" style={{ background: 'rgba(226,131,111,0.35)' }} />
                  High match
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded" style={{ background: 'rgba(217,180,74,0.35)' }} />
                  Moderate
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded" style={{ background: 'rgba(162,155,254,0.35)' }} />
                  Low match
                </span>
              </div>
              <p className="text-xs mt-2" style={{ color: 'var(--muted)', opacity: 0.7 }}>
                Click any highlighted passage or source card to navigate between them.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
