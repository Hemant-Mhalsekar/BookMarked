import colors from 'tailwindcss/colors'

/**
 * "Cosy bookshop" look: cream paper, warm ink, wooden shelves, forest green for actions,
 * mustard and terracotta as accents, soft rounded corners, Playfair headlines over Poppins
 * and Caveat for small handwritten asides. slate maps to the warm stone greys so older
 * pages pick up the palette, and the old brand scale resolves to ink.
 */
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        slate: colors.stone,
        ink: '#2A2119',
        paper: { DEFAULT: '#F5EEE1', low: '#EFE5D3', card: '#FBF7EF' },
        kraft: '#EADBC3',
        wood: { DEFAULT: '#8A5A35', dark: '#5E3B22' },
        forest: { DEFAULT: '#2F4A3A', deep: '#253B2E', soft: '#D6DFCF' },
        line: '#E6D9C3',
        muted: '#6E6052',
        sage: '#8FA58C',
        mustard: { DEFAULT: '#E3A92B', ink: '#2A2119', soft: '#F6E6BC' },
        coral: { DEFAULT: '#C2562F', deep: '#A0391B' },
        plum: '#6B2D4F',
        blush: '#F6DDD2',
        brand: {
          50: '#EFE5D3',
          100: '#E6D9C3',
          500: '#6E6052',
          600: '#4A3D31',
          700: '#2A2119',
          800: '#2A2119',
          900: '#2A2119',
        },
      },
      fontFamily: {
        sans: ['Poppins', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['Playfair', '"Playfair Display"', 'Georgia', 'serif'],
        mono: ['"Source Code Pro"', 'ui-monospace', 'monospace'],
        hand: ['Caveat', 'cursive'],
      },
      borderRadius: {
        DEFAULT: '6px',
        sm: '4px',
        md: '8px',
        lg: '12px',
        xl: '16px',
        '2xl': '22px',
      },
      boxShadow: {
        sm: '0 1px 2px rgba(60, 35, 15, 0.08)',
        md: '0 4px 10px -4px rgba(60, 35, 15, 0.2)',
        lg: '0 24px 40px -24px rgba(60, 35, 15, 0.5)',
        cover: 'inset 7px 0 0 rgba(0, 0, 0, 0.14), 0 10px 18px -10px rgba(60, 35, 15, 0.6)',
        lift: 'inset 7px 0 0 rgba(0, 0, 0, 0.14), 0 22px 30px -14px rgba(60, 35, 15, 0.6)',
        shelf: '0 10px 0 #5E3B22, 0 22px 24px -6px rgba(60, 35, 15, 0.35)',
      },
      transitionTimingFunction: {
        editorial: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
      },
      keyframes: {
        rise: { from: { transform: 'translateY(22px)', opacity: '0' }, to: { transform: 'none', opacity: '1' } },
        pop: {
          '0%': { transform: 'scale(.85) rotate(-4deg)', opacity: '0' },
          '60%': { transform: 'scale(1.03) rotate(1deg)', opacity: '1' },
          '100%': { transform: 'none' },
        },
        glow: { '0%,100%': { opacity: '.85' }, '50%': { opacity: '1' } },
        sway: { '0%,100%': { transform: 'rotate(-2deg)' }, '50%': { transform: 'rotate(2deg)' } },
        steam: {
          '0%': { transform: 'translateY(0) scaleX(1)', opacity: '0' },
          '30%': { opacity: '.7' },
          '100%': { transform: 'translateY(-34px) scaleX(1.6)', opacity: '0' },
        },
        laser: { '0%,100%': { top: '8%' }, '50%': { top: '86%' } },
        stamp: {
          '0%': { transform: 'scale(1.8) rotate(-2deg)', opacity: '0' },
          '60%': { transform: 'scale(.95) rotate(9deg)', opacity: '1' },
          '100%': { transform: 'scale(1) rotate(7deg)' },
        },
        drop: {
          '0%': { transform: 'translateY(-140px) rotate(-20deg)', opacity: '0' },
          '70%': { transform: 'translateY(6px) rotate(3deg)', opacity: '1' },
          '100%': { transform: 'none' },
        },
        burst: {
          '0%': { transform: 'translate(0,0) scale(.4)', opacity: '1' },
          '100%': { transform: 'translate(var(--dx),var(--dy)) scale(1)', opacity: '0' },
        },
        'rise-sm': { from: { transform: 'translateY(14px)', opacity: '0' }, to: { transform: 'none', opacity: '1' } },
        fade: { from: { opacity: '0' }, to: { opacity: '1' } },
        menu: { from: { transform: 'translateY(-6px) scale(.97)', opacity: '0' }, to: { transform: 'none', opacity: '1' } },
        sheet: { from: { transform: 'translateX(100%)' }, to: { transform: 'none' } },
        'sheet-up': { from: { transform: 'translateY(24px)', opacity: '0' }, to: { transform: 'none', opacity: '1' } },
        bump: { '0%': { transform: 'scale(1)' }, '40%': { transform: 'scale(1.45)' }, '100%': { transform: 'scale(1)' } },
        ring: {
          '0%,100%': { transform: 'rotate(0)' },
          '15%': { transform: 'rotate(14deg)' }, '30%': { transform: 'rotate(-12deg)' },
          '45%': { transform: 'rotate(8deg)' }, '60%': { transform: 'rotate(-5deg)' }, '75%': { transform: 'rotate(2deg)' },
        },
        'cover-in': {
          from: { transform: 'translateY(18px) rotate(-4deg) scale(.96)', opacity: '0' },
          to: { transform: 'none', opacity: '1' },
        },
        draw: { from: { strokeDashoffset: 'var(--len, 60)' }, to: { strokeDashoffset: '0' } },
        shimmer: { from: { backgroundPosition: '100% 0' }, to: { backgroundPosition: '0 0' } },
        toast: {
          '0%': { transform: 'translateY(30px)', opacity: '0' },
          '12%,85%': { transform: 'none', opacity: '1' },
          '100%': { transform: 'translateY(10px)', opacity: '0' },
        },
      },
      animation: {
        rise: 'rise .45s ease both',
        pop: 'pop .55s ease both',
        glow: 'glow 3.5s ease-in-out infinite',
        sway: 'sway 6s ease-in-out infinite',
        steam: 'steam 2.8s ease-out infinite',
        laser: 'laser 1.6s ease-in-out infinite',
        stamp: 'stamp .5s .15s ease both',
        drop: 'drop .7s cubic-bezier(.2,.8,.3,1.2) both',
        burst: 'burst .9s ease-out both',
        toast: 'toast 2.6s ease both',
        'rise-sm': 'rise-sm .35s cubic-bezier(.2,.7,.2,1) both',
        fade: 'fade .25s ease-out both',
        menu: 'menu .18s cubic-bezier(.2,.7,.2,1) both',
        sheet: 'sheet .3s cubic-bezier(.2,.8,.2,1) both',
        'sheet-up': 'sheet-up .3s cubic-bezier(.2,.8,.2,1) both',
        shimmer: 'shimmer 1.6s linear infinite',
        bump: 'bump .45s cubic-bezier(.3,1.6,.5,1) both',
        ring: 'ring .9s ease-in-out both',
        'cover-in': 'cover-in .6s cubic-bezier(.2,.8,.2,1) both',
        draw: 'draw .6s .2s ease-out both',
      },
    },
  },
  plugins: [],
}
