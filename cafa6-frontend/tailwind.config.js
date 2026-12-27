/** @type {import('tailwindcss').Config} */
export default {
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#0E8B7C',
          50: '#EFF9F7',
          100: '#DDF3EE',
          200: '#B5E8DD',
          300: '#5EEAD4',
          400: '#2DD4BF',
          500: '#0E8B7C',
          600: '#0B7A6D',
          700: '#0F766E',
          800: '#0F3B42',
          900: '#0A1F2E',
        },
        helix: {
          bg: '#EFF4F4',
          surface: '#FFFFFF',
          border: '#E1E9EA',
          navy: '#0B2533',
          muted: '#5B6F7A',
          sidebar: '#0A1F2E',
          sidebarActive: '#0F3B42',
          sidebarMuted: '#8FA7B3',
          teal: '#0E8B7C',
          tealHover: '#0B7A6D',
          tealSoft: '#DDF3EE',
          tealEyebrow: '#0F766E',
          mint: '#5EEAD4',
          mintBar: '#2DD4BF',
          goBlue: '#2F6FDB',
          bpAmber: '#D99A3D',
          warnBg: '#FEF6E6',
          warnBorder: '#F2DFB5',
          warnText: '#8A5A0B',
          success: '#0F9F6E',
          tableHeader: '#F3F7F7',
          track: '#E3ECEC',
        },
        accent: {
          cyan: '#2DD4BF',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          page: '#EFF4F4',
        },
        card: {
          DEFAULT: '#FFFFFF',
        },
      },
      fontFamily: {
        serif: ['"Source Serif 4"', 'Georgia', 'Cambria', 'serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderColor: {
        DEFAULT: '#E1E9EA',
      },
      borderRadius: {
        card: '24px',
      },
      boxShadow: {
        card: '0 10px 30px rgba(11, 37, 51, 0.06)',
        'teal-glow': '0 10px 24px rgba(14, 139, 124, 0.24)',
      },
    },
  },
};
