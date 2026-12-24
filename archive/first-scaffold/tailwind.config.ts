import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "var(--brand-50, #eef2ff)",
          100: "var(--brand-100, #e0e7ff)",
          500: "var(--brand-500, #4e5b92)",
          600: "var(--brand-600, #3f4b7c)",
          700: "var(--brand-700, #323b63)",
          900: "var(--brand-900, #1f2540)",
        },
        accent: {
          500: "var(--accent-500, #0d9488)",
          600: "var(--accent-600, #0f766e)",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
