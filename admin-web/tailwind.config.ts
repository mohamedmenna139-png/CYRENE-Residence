import type { Config } from "tailwindcss";

/** Every colour reads a token from globals.css, so light and dark share one source. */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: token("navy"),
        gold: token("gold"),
        "gold-ink": token("gold-ink"),
        "gold-soft": token("gold-soft"),
        canvas: token("canvas"),
        surface: token("surface"),
        "surface-2": token("surface-2"),
        ink: token("ink"),
        muted: token("muted"),
        line: token("line"),
        ok: token("ok"),
        warn: token("warn"),
        bad: token("bad"),
        info: token("info"),
        // Older names still used by kept components.
        card: token("surface"),
        paper: token("canvas"),
        sand: token("gold"),
        sea: token("info"),
        coral: token("bad"),
      },
      fontFamily: {
        display: ["var(--font-display)", "var(--font-body)", "Tahoma", "sans-serif"],
        serif: ["var(--font-display)", "Tahoma", "sans-serif"],
        sans: ["var(--font-body)", "Tahoma", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
