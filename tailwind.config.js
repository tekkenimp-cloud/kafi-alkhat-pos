/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'Segoe UI', 'Tahoma', 'sans-serif'],
      },
      colors: {
        espresso: {
          50: '#FAF6F0',
          100: '#F2E8DA',
          200: '#E5D1B8',
          300: '#D3B08A',
          400: '#C87D2F',
          500: '#B06620',
          600: '#8F4E17',
          700: '#5C3418',
          800: '#2D1D14',
          900: '#1C130E',
          950: '#120B08',
        },
      },
    },
  },
  plugins: [],
};
