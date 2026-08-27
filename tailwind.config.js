/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Surface scale — deep black → charcoal
        ink: {
          950: '#070709',
          900: '#0B0B0E',
          850: '#0F0F13',
          800: '#131318',
          700: '#1A1A21',
          600: '#22222B',
          500: '#2C2C36',
        },
        // Brand — deep emerald
        brand: {
          200: '#f7f3eb',
          300: '#eee8dc',
          400: '#e1d9ca',
          500: '#cfc4b1',
          600: '#b7aa95',
          700: '#958a79',
        },
        // Burgundy / dark red for destructive actions
        wine: {
          500: '#9F2B3D',
          600: '#7F1F30',
          700: '#5E1624',
        },
        // Muted gold accents (used sparingly)
        gold: {
          300: '#D9C08F',
          400: '#C7A972',
          500: '#B5985A',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        panel: '0 1px 0 0 rgba(255,255,255,0.04) inset, 0 16px 40px -24px rgba(0,0,0,0.8)',
        pop: '0 12px 32px -8px rgba(0,0,0,0.7)',
      },
      transitionDuration: {
        150: '150ms',
        200: '200ms',
      },
    },
  },
  plugins: [],
}
