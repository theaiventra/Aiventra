import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Inter", "Helvetica Neue", "Arial", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "SF Mono", "Menlo", "Consolas", "Liberation Mono", "monospace"],
      },
      /* Deliberate gaps in the scale. Nothing sits in the 18–28px mush. */
      fontSize: {
        "mono-xs": ["10px", { lineHeight: "1.3", letterSpacing: "0.1em" }],
        "mono-sm": ["11px", { lineHeight: "1.4", letterSpacing: "0.06em" }],
        xs: ["12px", { lineHeight: "1.5", letterSpacing: "0" }],
        sm: ["13px", { lineHeight: "1.6" }],
        base: ["15px", { lineHeight: "1.7" }],
        lead: ["17px", { lineHeight: "1.6", letterSpacing: "-0.005em" }],
        h3: ["15px", { lineHeight: "1.35", letterSpacing: "-0.01em" }],
        h2: ["22px", { lineHeight: "1.25", letterSpacing: "-0.02em" }],
        h1: ["34px", { lineHeight: "1.1", letterSpacing: "-0.028em" }],
        display: ["clamp(2.75rem, 6vw, 4.25rem)", { lineHeight: "0.98", letterSpacing: "-0.04em" }],
        hero: ["clamp(3.25rem, 8.5vw, 5.75rem)", { lineHeight: "0.94", letterSpacing: "-0.045em" }],
        numeral: ["clamp(2.5rem, 5vw, 3.5rem)", { lineHeight: "1", letterSpacing: "-0.04em" }],
      },
      colors: {
        ink: {
          DEFAULT: "#0C0A09",
          50: "#FAFAF9", 100: "#F5F5F4", 200: "#E7E5E4", 300: "#D6D3D1",
          400: "#A8A29E", 500: "#78716C", 600: "#57534E", 700: "#3B3835",
          800: "#26231F", 900: "#171412", 950: "#0C0A09",
        },
      },
      borderRadius: { DEFAULT: "5px", md: "7px", lg: "10px", xl: "16px" },
      boxShadow: {
        hair: "0 0 0 1px rgb(12 10 9 / 0.06)",
        lift: "0 1px 2px rgb(12 10 9 / 0.04), 0 8px 24px -8px rgb(12 10 9 / 0.10)",
        deep: "0 2px 4px rgb(12 10 9 / 0.04), 0 16px 48px -12px rgb(12 10 9 / 0.16)",
      },
      maxWidth: { reading: "66ch", app: "1080px", wide: "1240px" },
      transitionTimingFunction: {
        out: "cubic-bezier(.16,1,.3,1)",
        snap: "cubic-bezier(.32,.72,0,1)",
      },
    },
  },
  plugins: [],
};
export default config;
