/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Deep industrial blue theme
        scada: {
          bg: '#041c32',
          sidebar: '#06284a',
          card: '#093663',
          border: '#114a82',
          accent: '#0078d4',
        },
        // Recording / temperature states
        temp: {
          line1: '#2563EB',
          line2: '#1E293B',
          line3: '#10B981',
          active: '#00F5D4',
          defrost: '#38BDF8',
          alert: '#EF4444',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      animation: {
        'fan-spin': 'spin 3s linear infinite',
        'fan-spin-slow': 'spin 6s linear infinite',
        'pulse-glow': 'pulse-glow 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'toast-in': 'toast-in 0.28s cubic-bezier(0.16, 1, 0.3, 1)',
        'fade-in': 'fade-in 0.2s ease-out',
        rise: 'rise 0.28s cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        'pulse-glow': {
          '0%, 100%': {
            opacity: 1,
            filter: 'drop-shadow(0 0 8px rgba(0, 245, 212, 0.6))',
          },
          '50%': {
            opacity: 0.6,
            filter: 'drop-shadow(0 0 2px rgba(0, 245, 212, 0.2))',
          },
        },
        'toast-in': {
          '0%': { opacity: '0', transform: 'translateY(10px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        rise: {
          '0%': { opacity: '0', transform: 'translateY(8px) scale(0.985)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
      },
      boxShadow: {
        panel: '0 24px 60px -24px rgba(0, 0, 0, 0.65)',
        glow: '0 0 24px -6px rgba(56, 189, 248, 0.55)',
      },
    },
  },
  plugins: [],
}
