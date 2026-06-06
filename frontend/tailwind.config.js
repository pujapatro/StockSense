/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Bloomberg-inspired dark palette
        terminal: {
          bg: "#0a0e14",
          panel: "#111722",
          border: "#1f2937",
          accent: "#f59e0b",
          green: "#22c55e",
          red: "#ef4444",
        },
        // Premium Swiss Neo-Nordic Minimalist palette
        nordic: {
          bg: "var(--bg-color)",
          panel: "var(--panel-color)",
          border: "var(--border-color)",
          accent: "var(--accent-color)",
          green: "var(--green-color)",
          red: "var(--red-color)",
          "green-bg": "var(--green-bg)",
          "red-bg": "var(--red-bg)",
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          tertiary: "var(--text-tertiary)",
        },
        gray: {
          50: "var(--text-primary)",
          100: "var(--text-primary)",
          200: "var(--text-primary)",
          300: "var(--text-secondary)",
          400: "var(--text-secondary)",
          500: "var(--text-tertiary)",
          600: "var(--text-tertiary)",
          700: "var(--text-tertiary)",
        },
      },
      fontFamily: {
        sans: ["Plus Jakarta Sans", "ui-sans-serif", "system-ui", "-apple-system", "sans-serif"],
        mono: ["Plus Jakarta Sans", "JetBrains Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};
