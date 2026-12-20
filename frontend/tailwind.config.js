/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef6ff',
          100: '#d9ebff',
          200: '#bfddff',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#2f6fed',
          600: '#255ed1',
          700: '#1d4aa8',
          800: '#1e3a8a',
          900: '#172554',
        },
        accent: {
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#6ee7b7',
          400: '#34d399',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
          800: '#065f46',
          900: '#064e3b',
        },
        surface: { DEFAULT: '#ffffff', muted: '#f8fafc', border: '#e2e8f0' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: { '4xl': '2rem' },
      boxShadow: {
        card: '0 1px 3px rgba(15, 23, 42, 0.08)',
        soft: '0 18px 40px -24px rgba(15, 23, 42, 0.25)',
        lift: '0 24px 60px -28px rgba(37, 94, 209, 0.35)',
        glow: '0 24px 70px -34px rgba(30, 64, 175, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.85)',
        'glow-teal': '0 24px 70px -34px rgba(13, 148, 136, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.85)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(18px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'progress-slide': {
          '0%': { transform: 'translateX(-110%)' },
          '100%': { transform: 'translateX(320%)' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(0.9)', opacity: '0.7' },
          '70%': { transform: 'scale(1.55)', opacity: '0' },
          '100%': { transform: 'scale(1.55)', opacity: '0' },
        },
      },
      animation: {
        float: 'float 6s ease-in-out infinite',
        'fade-up': 'fade-up 0.7s cubic-bezier(0.22, 1, 0.36, 1) both',
        'progress-slide': 'progress-slide 1.4s ease-in-out infinite',
        'pulse-ring': 'pulse-ring 2.2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};
