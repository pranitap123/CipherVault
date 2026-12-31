const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // Values live in src/index.css, once for light and once for dark.
      colors: {
        page: token("page"),
        surface: token("surface"),
        hover: token("hover"),
        subtle: token("subtle"),
        line: { DEFAULT: token("line"), strong: token("line-strong") },
        ink: { DEFAULT: token("ink"), muted: token("ink-muted"), faint: token("ink-faint") },
        accent: { DEFAULT: token("accent"), hover: token("accent-hover"), soft: token("accent-soft"), on: token("accent-on") },
        ok: token("ok"),
        warn: token("warn"),
        danger: token("danger"),
        // The encryption panel is dark in both themes.
        cipher: { DEFAULT: "#12291e", raised: "#1b3a2b", line: "#2f5341", ink: "#e6efe8", muted: "#a5bdae", altered: "#ff8a5c" },
        // Flat blocks of colour, the same in both themes. Text on them is cipher or cream.
        block: { mint: "#b5dcc4", mustard: "#f3b83a", pink: "#f3bccb", blue: "#2f49b5", orange: "#f0653a", cream: "#f5f0e1" },
      },
      fontFamily: {
        display: ["'Archivo Variable'", "'IBM Plex Sans'", "sans-serif"],
        sans: ["'IBM Plex Sans'", "system-ui", "sans-serif"],
        mono: ["'IBM Plex Mono'", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
