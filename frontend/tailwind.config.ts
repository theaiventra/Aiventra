import type { Config } from "tailwindcss";

/**
 * Design tokens.
 *
 * Direction (from the references: CoolDock/Supaste, Cuberto, Outcrowd, Rekorder,
 * IEEE RAS, plus Apple, Linear, Vercel, Stripe):
 *   - warm paper canvas, near-black ink, white surfaces that float on it
 *   - very large, tightly tracked display type; an italic serif for the one
 *     word in a headline that carries the meaning
 *   - one saturated accent (ultramarine), used for AI moments and focus only.
 *     Orange/red was tempting, but scores already use amber and rose, and a
 *     brand colour that looks like "risk" would make every report harder to read.
 *   - big radii on surfaces, pills for controls, mono for labels and metadata
 */
const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter Variable", "Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
        serif: ["Instrument Serif", "ui-serif", "Georgia", "Cambria", "Times New Roman", "serif"],
        mono: ["JetBrains Mono Variable", "JetBrains Mono", "ui-monospace", "SFMono-Regular", "SF Mono", "Menlo", "Consolas", "monospace"],
      },
      fontSize: {
        "mono-xs": ["10.5px", { lineHeight: "1.3", letterSpacing: "0.08em" }],
        "mono-sm": ["11.5px", { lineHeight: "1.4", letterSpacing: "0.04em" }],
        xs: ["12px", { lineHeight: "1.5" }],
        sm: ["13.5px", { lineHeight: "1.6" }],
        base: ["15.5px", { lineHeight: "1.7" }],
        lead: ["18px", { lineHeight: "1.6", letterSpacing: "-0.01em" }],
        h3: ["16px", { lineHeight: "1.35", letterSpacing: "-0.015em" }],
        h2: ["24px", { lineHeight: "1.2", letterSpacing: "-0.025em" }],
        h1: ["40px", { lineHeight: "1.05", letterSpacing: "-0.035em" }],
        display: ["clamp(2.75rem, 6.2vw, 5.25rem)", { lineHeight: "0.95", letterSpacing: "-0.05em" }],
        hero: ["clamp(3.4rem, 9.4vw, 8rem)", { lineHeight: "0.9", letterSpacing: "-0.058em" }],
        numeral: ["clamp(2.75rem, 5.5vw, 4.5rem)", { lineHeight: "1", letterSpacing: "-0.05em" }],
        giant: ["clamp(5rem, 19vw, 17rem)", { lineHeight: "0.8", letterSpacing: "-0.07em" }],
      },
      colors: {
        ink: {
          DEFAULT: "#0C0A09",
          50: "#FAFAF9", 100: "#F5F5F4", 200: "#E7E5E4", 300: "#D6D3D1",
          400: "#A8A29E", 500: "#78716C", 600: "#57534E", 700: "#3B3835",
          800: "#26231F", 900: "#171412", 950: "#0C0A09",
        },
        /* The canvas. Slightly warmer and darker than white so white surfaces float. */
        paper: { DEFAULT: "#F1F0EC", deep: "#E8E6E1" },
        accent: {
          DEFAULT: "#2E4BFF",
          50: "#EEF1FF", 100: "#DEE4FF", 200: "#BCC8FF", 300: "#93A5FF",
          400: "#6C83FF", 500: "#4A63FF", 600: "#2E4BFF", 700: "#1F37D9", 800: "#1A2DAD",
        },
      },
      borderRadius: {
        DEFAULT: "8px", md: "10px", lg: "14px", xl: "20px", "2xl": "28px", "3xl": "36px",
      },
      boxShadow: {
        hair: "0 0 0 1px rgb(12 10 9 / 0.06)",
        lift: "0 1px 2px rgb(12 10 9 / 0.04), 0 8px 24px -8px rgb(12 10 9 / 0.10)",
        deep: "0 2px 4px rgb(12 10 9 / 0.04), 0 24px 64px -16px rgb(12 10 9 / 0.22)",
        float: "0 1px 0 rgb(255 255 255 / 0.6) inset, 0 10px 30px -10px rgb(12 10 9 / 0.18)",
        glow: "0 0 0 1px rgb(46 75 255 / 0.25), 0 8px 32px -8px rgb(46 75 255 / 0.45)",
      },
      maxWidth: { reading: "66ch", app: "1080px", wide: "1280px" },
      transitionTimingFunction: {
        out: "cubic-bezier(.16,1,.3,1)",
        snap: "cubic-bezier(.32,.72,0,1)",
      },
      keyframes: {
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
        caret: { "0%,100%": { opacity: "1" }, "50%": { opacity: "0" } },
      },
      animation: {
        marquee: "marquee 40s linear infinite",
        caret: "caret 1s steps(1) infinite",
      },
    },
  },
  plugins: [],
};
export default config;
