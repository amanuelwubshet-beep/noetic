/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './src/renderer/index.html',
    './src/renderer/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Minimal palette: three soft light colours (cream, blue-grey, mint) and one bright accent (indigo).
        brand: {
          50: '#eeeefd',
          100: '#e0e0fb',
          200: '#c7c7f7',
          300: '#a5a5f2',
          400: '#7f7fef',
          500: '#5b5bf0',
          600: '#4b4bdb',
          700: '#3b3bb8',
          800: '#2e2e90',
          900: '#222270',
        },
        violet: {
          400: '#7f7fef',
          500: '#5b5bf0',
          600: '#4b4bdb',
        },
        soft: {
          cream: '#f4f2ee',
          blue: '#e8edf5',
          mint: '#e6f1ec',
        },
        surface: {
          DEFAULT: '#f4f2ee',
          raised: '#ffffff',
          dark: '#111216',
          'dark-raised': '#181a20',
        },
        ink: {
          DEFAULT: '#1f2330',
          muted: '#6b7080',
          faint: '#9a9fad',
          dark: '#f3f4f7',
          'dark-muted': '#a3a7b5',
          'dark-faint': '#6f7384',
        },
        border: {
          DEFAULT: '#e4e1da',
          dark: '#2a2d36',
        },
        success: { DEFAULT: '#5f9e82', dark: '#4f8a70' },
        warning: { DEFAULT: '#c9a25c', dark: '#b8914e' },
        danger: { DEFAULT: '#c46f6f', dark: '#b15f5f' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        // Claymorphic depth: soft outer shadow, a bright top highlight and a
        // darker inner bottom edge. Values live in styles.css so dark mode can swap them.
        card: 'none',
        lift: 'none',
        glow: 'none',
        clay: 'none',
        'clay-press': 'none',
      },
      keyframes: {
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        float: {
          '0%, 100%': { transform: 'translate3d(0,0,0) scale(1)' },
          '50%': { transform: 'translate3d(0,-18px,0) scale(1.04)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.6s infinite',
        'fade-up': 'fade-up 0.35s cubic-bezier(0.22, 1, 0.36, 1) both',
        float: 'float 9s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
