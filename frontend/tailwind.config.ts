import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        // Swap to Inter/Geist here if your build has network access at build time.
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      fontSize: {
        micro: ["11px", { lineHeight: "1.4", letterSpacing: "0.08em" }],
        xs: ["12px", { lineHeight: "1.5" }],
        sm: ["13px", { lineHeight: "1.6" }],
        base: ["15px", { lineHeight: "1.65" }],
        lg: ["17px", { lineHeight: "1.55" }],
        h3: ["15px", { lineHeight: "1.4", letterSpacing: "-0.01em" }],
        h2: ["20px", { lineHeight: "1.3", letterSpacing: "-0.015em" }],
        h1: ["32px", { lineHeight: "1.15", letterSpacing: "-0.02em" }],
        display: ["48px", { lineHeight: "1.05", letterSpacing: "-0.03em" }],
        "display-lg": ["58px", { lineHeight: "1.02", letterSpacing: "-0.035em" }],
      },
      borderRadius: { DEFAULT: "6px", md: "8px", lg: "10px", xl: "14px" },
      boxShadow: {
        subtle: "0 1px 2px rgb(0 0 0 / 0.04)",
        raised: "0 4px 16px -4px rgb(0 0 0 / 0.08), 0 1px 3px rgb(0 0 0 / 0.04)",
      },
      maxWidth: { reading: "68ch", app: "1120px", marketing: "1180px" },
      keyframes: {
        "fade-in": { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        "fade-up": { "0%": { opacity: "0", transform: "translateY(8px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
        pulse2: { "0%,100%": { opacity: "0.3" }, "50%": { opacity: "1" } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: {
        "fade-in": "fade-in .25s cubic-bezier(.16,1,.3,1) both",
        "fade-up": "fade-up .3s cubic-bezier(.16,1,.3,1) both",
        pulse2: "pulse2 1.4s ease-in-out infinite",
        shimmer: "shimmer 1.6s infinite",
      },
    },
  },
  plugins: [],
};
export default config;
