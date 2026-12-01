/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          bg: 'var(--bg)',
          'bg-2': 'var(--bg-2)',
          surface: 'var(--surface)',
          'surface-2': 'var(--surface-2)',
          text: 'var(--text)',
          muted: 'var(--muted)',
          border: 'var(--border)',
          gold: 'var(--gold)',
          'gold-soft': 'var(--gold-soft)',
          teal: 'var(--teal)',
          'teal-soft': 'var(--teal-soft)',
          coral: 'var(--coral)',
          'coral-soft': 'var(--coral-soft)',
          green: 'var(--green)',
          'green-soft': 'var(--green-soft)',
        },
      },
      fontFamily: {
        serif: ['Fraunces', 'serif'],
        sans: ['IBM Plex Sans', 'system-ui', 'sans-serif'],
        mono: ['IBM Plex Mono', 'monospace'],
      },
      borderRadius: {
        'xl': '12px',
        '2xl': '20px',
      },
      boxShadow: {
        'card': '0 1px 2px rgba(22,35,58,.06), 0 8px 24px rgba(22,35,58,.08)',
        'card-dark': '0 1px 2px rgba(0,0,0,.3), 0 12px 30px rgba(0,0,0,.35)',
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'slide-in-right': 'slideInRight 0.3s ease-out',
        'pulse-soft': 'pulseSoft 2s ease-in-out infinite',
        'dot-pulse': 'dotPulse 1.5s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideInRight: {
          '0%': { opacity: '0', transform: 'translateX(24px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
        dotPulse: {
          '0%, 100%': { boxShadow: '0 0 0 0 var(--gold)' },
          '50%': { boxShadow: '0 0 0 6px transparent' },
        },
      },
    },
  },
  plugins: [],
}
