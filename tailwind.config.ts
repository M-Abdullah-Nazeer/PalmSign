import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#10241f',
        sage: '#dfeee8',
        mist: '#f3f8f6',
        teal: '#0f766e',
      },
      boxShadow: {
        soft: '0 18px 55px rgba(16,36,31,.08)',
      },
    },
  },
  plugins: [],
};

export default config;
