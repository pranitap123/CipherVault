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
      },
      fontFamily: {
        sans: ["'IBM Plex Sans'", "system-ui", "sans-serif"],
        mono: ["'IBM Plex Mono'", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
