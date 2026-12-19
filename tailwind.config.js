/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--color-canvas)',
        surface: 'var(--color-surface)',
        elevated: 'var(--color-elevated)',
        subtle: 'var(--color-border)',
        'text-primary': 'var(--color-text-primary)',
        'text-muted': 'var(--color-text-muted)',
        gold: 'var(--color-accent-gold)',
        crimson: 'var(--color-accent-crimson)',
        arcane: 'var(--color-accent-arcane)',
        emerald: 'var(--color-accent-emerald)',
      },
      fontFamily: {
        display: ['"Cinzel"', 'Georgia', '"Times New Roman"', 'serif'],
        sans: ['system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', '"Cascadia Code"', '"Fira Code"', 'monospace'],
      },
    },
  },
  plugins: [],
};
