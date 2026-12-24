/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: [
    './src/renderer/index.html',
    './src/renderer/src/**/*.{js,ts,jsx,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        'bg-alt': 'var(--bg-alt)',
        surface: 'var(--surface)',
        raised: 'var(--surface-raised)',
        line: 'var(--border)',
        ink: 'var(--text)',
        'ink-2': 'var(--text-2)',
        'ink-muted': 'var(--text-muted)',
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          contrast: 'var(--accent-contrast)'
        },
        gold: 'var(--gold)',
        jade: 'var(--secondary)',
        glacier: 'var(--info)',
        again: 'var(--again)',
        hard: 'var(--hard)',
        good: 'var(--good)',
        easy: 'var(--easy)'
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace']
      },
      boxShadow: {
        soft: 'var(--shadow-md)',
        deep: 'var(--shadow-lg)',
        glow: '0 0 32px rgba(255,255,255,0.08)'
      },
      backgroundImage: {
        'grad-gold': 'linear-gradient(135deg, #FBF4E4 0%, #ECD8AE 55%, #D9BC82 100%)',
        'grad-card': 'linear-gradient(160deg, #2D5A3D 0%, #1B3826 100%)',
        'grad-streak': 'linear-gradient(135deg, #3E7351, #22462F)'
      }
    }
  },
  plugins: []
}
