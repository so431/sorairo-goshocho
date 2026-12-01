/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'media',
  theme: {
    extend: {
      colors: {
        ivory: { DEFAULT: '#FBF7EE', 2: '#F4EEDF', 3: '#EAE1CB' },
        night: { DEFAULT: '#17161D', 2: '#211F29', 3: '#2C2935', 4: '#3A3645' },
        shu: { DEFAULT: '#B8282E', 2: '#D9454A', soft: '#F6D7D5', pink: '#EE9CA7' },
        gold: { DEFAULT: '#C9A96E', 2: '#E3CF9F', deep: '#9C7D43' },
        sky: { bonus: '#6FA8DC' },
        ink: { DEFAULT: '#2E2A33', 2: '#6B6573', 3: '#9A93A3' },
      },
      fontFamily: {
        sans: ['"Hiragino Maru Gothic ProN"', '"M PLUS Rounded 1c"', '"Hiragino Sans"', 'system-ui', 'sans-serif'],
        num: ['"SF Pro Rounded"', '"Hiragino Maru Gothic ProN"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 6px 20px rgba(70, 40, 30, .08), 0 1px 3px rgba(70, 40, 30, .06)',
      },
    },
  },
  plugins: [],
};
