import type { Config } from 'tailwindcss';
const config: Config = {
  content: ['./src/**/*.{ts,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        ink: '#161412', paper: '#fbf8f2', brand: { DEFAULT: 'var(--brand)', dark: 'var(--brand-dark)' },
        accent: 'var(--accent)', muted: '#6b6459', line: '#e4dccd',
      },
      fontFamily: {
        sans: ['"Noto Sans Telugu"', '"Telugu Sangam MN"', 'Gautami', 'system-ui', 'sans-serif'],
        serif: ['"Noto Serif Telugu"', '"Telugu Sangam MN"', 'Georgia', 'serif'],
      },
      boxShadow: { card: '0 1px 2px rgba(22,20,18,.06), 0 8px 24px rgba(22,20,18,.05)' },
      maxWidth: { shell: '1240px' },
    },
  },
  plugins: [],
};
export default config;
