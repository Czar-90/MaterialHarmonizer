/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'bone-white': 'var(--color-bone-white)',
        'obsidian': 'var(--color-obsidian)',
        'graphite-veil': 'var(--color-graphite-veil)',
        'ash-border': 'var(--color-ash-border)',
        'fog-blue': 'var(--color-fog-blue)',
        'pure-black': 'var(--color-pure-black)',
        'prism-red': 'var(--color-prism-red)',
        'prism-cyan': 'var(--color-prism-cyan)',
        'prism-lime': 'var(--color-prism-lime)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Inter', 'system-ui', 'sans-serif'],
      },
      spacing: {
        '16': '16px',
        '20': '20px',
        '40': '40px',
        '56': '56px',
        '60': '60px',
        '64': '64px',
        '72': '72px',
        '108': '108px',
      },
      borderRadius: {
        'md': '5px',
        'xl': '15px',
        'full': '9999px',
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-in-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'duplication': 'duplication 6.65s cubic-bezier(0.52, 0.01, 0, 1) infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        duplication: {
          '0%': { transform: 'scale(1) translateX(0)', opacity: '1' },
          '30%': { transform: 'scale(1) translateX(0)', opacity: '1' },
          '40%': { transform: 'scale(0.9) translateX(-40px)', opacity: '0.8', filter: 'blur(2px)' },
          '60%': { transform: 'scale(0.8) translateX(-80px)', opacity: '0.6', filter: 'blur(4px)' },
          '80%': { transform: 'scale(0.7) translateX(-120px)', opacity: '0.4', filter: 'blur(6px)' },
          '100%': { transform: 'scale(1) translateX(0)', opacity: '1' },
        }
      }
    },
  },
  plugins: [],
}
