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
        // Flat palette: one muted indigo accent on plain neutral surfaces.
        brand: {
          50: '#f3f7f1',
          100: '#e6efe4',
          200: '#cfe0d0',
          300: '#b3cdb6',
          400: '#97b99d',
          500: '#7fa88a',
          600: '#6a9476',
          700: '#557a5f',
          800: '#41604a',
          900: '#2f4536',
        },
        violet: {
          400: '#97b99d',
          500: '#7fa88a',
          600: '#6a9476',
        },
        surface: {
          DEFAULT: '#f5f4f0',
          raised: '#fffefb',
          dark: '#000000',
          'dark-raised': '#0d0d0d',
        },
        ink: {
          DEFAULT: '#2c3038',
          muted: '#6b7079',
          faint: '#9aa0a8',
          dark: '#ffffff',
          'dark-muted': '#a1a1aa',
          'dark-faint': '#71717a',
        },
        // Hairlines are darker than before so every divider and panel edge reads clearly.
        border: {
          DEFAULT: '#dcd9d1',
          dark: '#1f1f1f',
        },
        success: { DEFAULT: '#6fa58a', dark: '#5b8f76' },
        warning: { DEFAULT: '#d8b070', dark: '#c49c5c' },
        danger: { DEFAULT: '#c98383', dark: '#b06c6c' },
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
