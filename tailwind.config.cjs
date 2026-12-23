/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./public/index.html'],
  theme: {
    extend: {
      colors: {
        agro: {
          950: '#05220a',
          900: '#083610',
          800: '#0d4a18',
          700: '#146322',
          600: '#1d7d2e',
          100: '#e6f4e8',
          50: '#f3faf4'
        }
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        serif: ['Lora', 'serif']
      }
    }
  },
  plugins: []
};
