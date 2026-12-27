import type { Config } from 'tailwindcss';
const config: Config = {
  content: ['./src/**/*.{ts,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        ink: '#101113', paper: '#faf6ef', brand: { DEFAULT: 'var(--brand)', dark: 'var(--brand-dark)' },
        accent: 'var(--accent)', muted: '#6b6459', line: '#e4dccd',
      },
      fontFamily: {
        sans: ['var(--font-sans)', '"Noto Sans Telugu"', '"Telugu Sangam MN"', 'system-ui', 'sans-serif'],
        serif: ['var(--font-serif)', '"Noto Serif Telugu"', '"Telugu Sangam MN"', 'Georgia', 'serif'],
        display: ['var(--font-display)', '"Playfair Display"', 'Georgia', 'serif'],
        'serif-en': ['var(--font-serif-en)', '"Libre Baskerville"', 'Georgia', 'serif'],
      },
      boxShadow: { card: '0 1px 2px rgba(16,17,19,.05), 0 8px 24px rgba(16,17,19,.05)' },
      maxWidth: { shell: '1240px' },
    },
  },
  plugins: [],
};
export default config;
