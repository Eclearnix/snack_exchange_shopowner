/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        market: {
          bg: '#F4FCF5',
          card: '#FFFFFF',
          surface: '#FAFAFC',
          border: '#E5E7EB',
          primary: '#4CBB17',
          primaryDark: '#4CBB17',
          primaryLight: '#4CBB17',
          tint: '#EAFCE2',
          ink: '#113819',
          green: '#4CBB17',
          red: '#EF4444',
          text: '#113819',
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
