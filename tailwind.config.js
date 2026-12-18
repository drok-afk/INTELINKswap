/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#F4F1FF',
          100: '#E7E1FF',
          500: '#6246F5',
          600: '#5136E0',
          700: '#3E28B4',
        },
        ink: '#17171F',
        muted: '#6E6E80',
        mist: '#F4F5F8',
        line: '#E6E7EF',
      },
      fontFamily: {
        sans: ['Manrope', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 12px 40px rgba(23, 23, 40, 0.06)',
      },
    },
  },
  plugins: [],
}
