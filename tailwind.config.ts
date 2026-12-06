import type { Config } from 'tailwindcss'

// An Astryx colour token as a Tailwind colour with opacity support.
const ax = (token: string) => `color-mix(in srgb, var(${token}) calc(<alpha-value> * 100%), transparent)`

const config: Config = {
  darkMode: ['class'],
  // Preflight lives in the `reset` layer of app/globals.css (Astryx, 18-01).
  corePlugins: { preflight: false },
  content: [
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      // Astryx token bridge (18-01): every colour reads the active Astryx theme (lib/ui/theme/), so a theme change
      // reaches pages that are not on Astryx components yet. color-mix keeps opacity modifiers (bg-background/95).
      colors: {
        brand: { DEFAULT: ax('--color-icon-red'), soft: ax('--color-background-red') },
        teal: { DEFAULT: ax('--color-icon-teal'), soft: ax('--color-background-teal') },
        // Session kinds (18-01): quality sessions violet, long runs blue; red stays for today/now and the brand
        quality: { DEFAULT: ax('--color-icon-purple'), soft: ax('--color-background-purple') },
        long: { DEFAULT: ax('--color-icon-blue'), soft: ax('--color-background-blue') },
        border: ax('--color-border'),
        input: ax('--color-border-control'),
        ring: ax('--color-border-red'),
        background: ax('--color-background-body'),
        foreground: ax('--color-text-primary'),
        primary: { DEFAULT: ax('--color-accent'), foreground: ax('--color-on-accent') },
        secondary: { DEFAULT: ax('--color-background-muted'), foreground: ax('--color-text-primary') },
        destructive: { DEFAULT: ax('--color-error'), foreground: ax('--color-on-error') },
        muted: { DEFAULT: ax('--color-background-muted'), foreground: ax('--color-text-secondary') },
        accent: { DEFAULT: ax('--color-background-muted'), foreground: ax('--color-text-primary') },
        popover: { DEFAULT: ax('--color-background-popover'), foreground: ax('--color-text-primary') },
        card: { DEFAULT: ax('--color-background-card'), foreground: ax('--color-text-primary') },
      },
      fontFamily: {
        display: ['var(--font-display)', 'var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        lg: 'var(--radius-container)',
        md: 'var(--radius-element)',
        sm: 'var(--radius-inner)',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
}

export default config
