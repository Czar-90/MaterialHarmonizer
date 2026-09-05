/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian:  '#08080a',
        onyx:      '#040406',
        carbon:    '#121317',
        graphite:  '#1c1d22',
        slate:     '#2e3038',
        smoke:     '#464853',
        ash:       '#5e616e',
        steel:     '#777a88',
        fog:       '#9194a1',
        mist:      '#acafb9',
        silver:    '#c7c9d1',
        bone:      '#e2e3e9',
        copper:    '#cc9166',
        'copper-dim': '#9e6e4a',
        'prism-red':  '#ff2a2a',
        'prism-cyan': '#2a7fff',
        'prism-lime': '#2aff2a',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        'hero': ['88px', { lineHeight: '1', letterSpacing: '0.01em' }],
        'display': ['64px', { lineHeight: '1.08', letterSpacing: '0.01em' }],
        'heading-xl': ['44px', { lineHeight: '1.13', letterSpacing: '0.01em' }],
        'heading': ['32px', { lineHeight: '1.2', letterSpacing: '-0.01em' }],
      },
      animation: {
        'fade-in':         'fadeIn 0.35s cubic-bezier(0.16,1,0.3,1) both',
        'slide-up':        'slideUp 0.35s cubic-bezier(0.16,1,0.3,1) both',
        'float':           'float 7s ease-in-out infinite',
        'prism-shimmer':   'prismShimmer 6.65s ease-in-out infinite',
        'ghost-duplicate': 'ghostDuplicate 4s cubic-bezier(0.52,0.01,0,1) infinite',
        'pulse-ring':      'pulseRing 2s infinite',
        'slow-spin':       'slowSpin 20s linear infinite',
        'progress-bar':    'progress-indeterminate 1.4s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(24px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px) rotateY(0deg)' },
          '33%': { transform: 'translateY(-12px) rotateY(8deg)' },
          '66%': { transform: 'translateY(-6px) rotateY(-5deg)' },
        },
        prismShimmer: {
          '0%': { filter: 'hue-rotate(0deg) brightness(1)' },
          '50%': { filter: 'hue-rotate(15deg) brightness(1.08)' },
          '100%': { filter: 'hue-rotate(0deg) brightness(1)' },
        },
        ghostDuplicate: {
          '0%':   { opacity: '0', transform: 'translate(0,0) scale(1)' },
          '20%':  { opacity: '0.45', transform: 'translate(18px,-10px) scale(1.02)' },
          '40%':  { opacity: '0.6', transform: 'translate(28px,-18px) scale(1.03)' },
          '60%':  { opacity: '0.35', transform: 'translate(18px,-10px) scale(1.01)' },
          '80%':  { opacity: '0.15', transform: 'translate(8px,-4px) scale(1)' },
          '100%': { opacity: '0', transform: 'translate(0,0) scale(1)' },
        },
        pulseRing: {
          '0%':   { transform: 'scale(0.95)', boxShadow: '0 0 0 0 rgba(42,127,255,0.4)' },
          '70%':  { transform: 'scale(1)',    boxShadow: '0 0 0 8px rgba(42,127,255,0)' },
          '100%': { transform: 'scale(0.95)', boxShadow: '0 0 0 0 rgba(42,127,255,0)' },
        },
        slowSpin: {
          from: { transform: 'rotate(0deg)' },
          to:   { transform: 'rotate(360deg)' },
        },
        'progress-indeterminate': {
          '0%':   { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(400%)' },
        },
      },
      backgroundImage: {
        'gradient-copper': 'linear-gradient(103deg, #ae9357, #ffd07a 40%, #ae9357 70%, rgba(189,157,79,0))',
        'gradient-void': 'radial-gradient(ellipse at 50% 0%, rgba(42,127,255,0.06) 0%, transparent 70%)',
        'gradient-surface': 'linear-gradient(180deg, #121317 0%, #08080a 100%)',
      },
    },
  },
  plugins: [],
}
