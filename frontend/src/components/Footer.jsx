/* No icons used in Footer — import removed to fix lucide-react compatibility */

const TECH_STACK = ['React.js', 'FastAPI', 'PostgreSQL', 'Redis', 'Tailwind CSS'];

export default function Footer() {
  return (
    <footer className="border-t mt-auto" style={{ borderColor: 'var(--border)' }}>
      <div className="max-w-[1180px] mx-auto px-7 py-8">
        <div className="flex flex-wrap justify-between items-center gap-5">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <svg className="w-6 h-6 flex-none" viewBox="0 0 32 32" fill="none">
              <circle cx="16" cy="16" r="15" stroke="var(--gold)" strokeWidth="1.4" />
              <circle cx="16" cy="9" r="2.4" fill="var(--gold)" />
              <circle cx="9" cy="20" r="2.4" fill="var(--teal)" />
              <circle cx="23" cy="20" r="2.4" fill="var(--teal)" />
              <path d="M16 11.2L9.8 18M16 11.2L22.2 18M9.8 19.6L22.2 19.6" stroke="var(--border)" strokeWidth="1" />
            </svg>
            <span className="font-serif font-semibold text-sm" style={{ color: 'var(--text)' }}>
              Thesis<span style={{ color: 'var(--gold)' }}>Atlas</span>
            </span>
          </div>

          {/* Tech stack */}
          <div className="flex flex-wrap gap-2">
            {TECH_STACK.map((t) => (
              <span
                key={t}
                className="text-xs px-3 py-1.5 rounded-full border transition-colors hover:border-[var(--gold)]"
                style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
              >
                {t}
              </span>
            ))}
          </div>

          {/* Meta */}
          <span className="text-xs flex items-center gap-1" style={{ color: 'var(--muted)' }}>
            Full-stack dissertation workflow platform
          </span>
        </div>
      </div>
    </footer>
  );
}
