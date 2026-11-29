import colors from 'tailwindcss/colors'

/**
 * "Bookclub Editorial" look: warm paper surfaces, ink text and buttons, sharp corners,
 * Playfair headlines over Poppins, and mustard / coral / sage / plum used sparingly as
 * colour blocks. slate is mapped to the warm stone greys so existing pages pick up the
 * paper palette, and the old brand blue scale now resolves to ink.
 */
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        slate: colors.stone,
        ink: '#1B1C19',
        paper: { DEFAULT: '#F8F7F2', low: '#F2F1EC' },
        line: '#E3E3DE',
        muted: '#5E5F5B',
        sage: '#789184',
        mustard: { DEFAULT: '#FFC928', ink: '#251A00', soft: '#FFF1C2' },
        coral: { DEFAULT: '#F04436', deep: '#BA1B15' },
        plum: '#8D087C',
        blush: '#FFDAD5',
        brand: {
          50: '#F2F1EC',
          100: '#E3E3DE',
          500: '#5E5F5B',
          600: '#34352F',
          700: '#1B1C19',
          800: '#1B1C19',
          900: '#1B1C19',
        },
      },
      fontFamily: {
        sans: ['Poppins', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['Playfair', '"Playfair Display"', 'Georgia', 'serif'],
        mono: ['"Source Code Pro"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        DEFAULT: '2px',
        sm: '2px',
        md: '2px',
        lg: '2px',
        xl: '2px',
        '2xl': '2px',
      },
      boxShadow: {
        sm: 'none',
        DEFAULT: 'none',
        md: '0 1px 2px rgba(27, 28, 25, 0.08)',
        lg: '0 10px 30px rgba(27, 28, 25, 0.12)',
        cover: '6px 8px 0 rgba(27, 28, 25, 0.12)',
      },
      transitionTimingFunction: {
        editorial: 'cubic-bezier(0.2, 0, 0, 1)',
      },
    },
  },
  plugins: [],
}
