/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "rgb(var(--color-ink-950) / <alpha-value>)",
          900: "rgb(var(--color-ink-900) / <alpha-value>)",
          700: "rgb(var(--color-ink-700) / <alpha-value>)",
        },
        accent: {
          DEFAULT: "rgb(var(--color-accent) / <alpha-value>)",
          muted: "rgb(var(--color-accent-muted) / <alpha-value>)",
          dark: "rgb(var(--color-accent-dark) / <alpha-value>)",
        },
      },
      fontFamily: {
        display: ["Helvetica", "Arial", "sans-serif"],
        sans: ["Helvetica", "Arial", "sans-serif"],
        ui: [
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Helvetica",
          "Arial",
          "var(--font-bengali)",
          "sans-serif",
        ],
        bengali: ["var(--font-bengali)", "Helvetica", "Arial", "sans-serif"],
        "bengali-serif": [
          "var(--font-bengali-serif)",
          "var(--font-bengali)",
          "Georgia",
          "serif",
        ],
      },
    },
  },
  plugins: [],
};
