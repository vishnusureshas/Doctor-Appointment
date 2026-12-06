/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#eef6ff', 100: '#d9ebff', 500: '#2f6fed', 600: '#255ed1', 700: '#1d4aa8' },
        surface: { DEFAULT: '#ffffff', muted: '#f8fafc', border: '#e2e8f0' },
      },
      boxShadow: { card: '0 1px 3px rgba(15, 23, 42, 0.08)' },
    },
  },
  plugins: [],
};
