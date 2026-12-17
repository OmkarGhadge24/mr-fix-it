/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "var(--paper)",
        ink: "var(--ink)",
        trace: "var(--trace)",
        sage: "var(--sage)",
        chalk: "var(--chalk)",
      },
      fontFamily: {
        display: ["Barlow Condensed", "sans-serif"],
        sans: ["Source Sans 3", "sans-serif"],
      },
    },
  },
  plugins: [],
};
