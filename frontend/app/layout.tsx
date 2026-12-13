import type { Metadata } from "next";
// Self-hosted through npm, so the build never depends on reaching a font CDN.
import "@fontsource-variable/inter";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aiventra — AI startup intelligence",
  description:
    "An AI consultant that interviews founders, refuses vague answers, and produces an investor-readiness report grounded in what you actually said.",
};

// Runs before paint so the correct theme is applied with no flash.
const THEME_SCRIPT = `(function(){var t=null;try{t=localStorage.getItem("aiventra:theme")}catch(e){}var d=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
