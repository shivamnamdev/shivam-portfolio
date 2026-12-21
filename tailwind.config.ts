import type { Config } from "tailwindcss";

// Dark textured theme (SCP-170, docs/architecture/dark-theme.md). Colours are set here once, so every page that already says
// bg-black or amber-500 follows: `black` is the charcoal page colour and `amber` is the yellow accent (the class names are kept
// so no page has to be rewritten). The values are checked by tests/unit/theme.spec.ts.
const config: Config = {
  content:[
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        black: '#0d0f14',
        amber: {
          50: '#fffbe6', 100: '#fff3b8', 200: '#ffe97a', 300: '#fcdc3f', 400: '#f8d21f',
          500: '#f5c80f', 600: '#d4a90a', 700: '#a98307', 800: '#7f6206', 900: '#5c4705', 950: '#382b03',
        },
        // The greys lean cool (towards the indigo texture) instead of the default warm stone, so text, borders and wells all sit on the charcoal page.
        stone: {
          50: '#f7f8fa', 100: '#eef0f3', 200: '#dfe2e8', 300: '#c4c9d2', 400: '#a3a9b5', 500: '#6c7280',
          600: '#4a4f5b', 700: '#2b303a', 800: '#1d2129', 900: '#12151c', 950: '#0b0d12',
        },
        surface: { DEFAULT: '#171a21', deep: '#12151c', well: '#0b0d12', line: '#262a33' },
        texture: '#7082ff',
      },
      fontFamily: {
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
        display:['var(--font-display)', 'var(--font-body)', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
    },
  },
  plugins:[],
};
export default config;
