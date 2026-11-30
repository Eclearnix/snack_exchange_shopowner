/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        market: {
          bg: '#F8F7FC',
          card: '#FFFFFF',
          surface: '#FAFAFC',
          border: '#E5E7EB',
          primary: '#6D3FE0',
          primaryDark: '#5B2BD6',
          primaryLight: '#7C4DFF',
          tint: '#F3EEFF',
          ink: '#1E1B4B',
          green: '#22C55E',
          red: '#EF4444',
          text: '#1E1B4B',
          muted: '#6B7280',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
};
