import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { Logo } from "@/components/Logo";
import { site } from "@/lib/site";
import "./globals.css";

const text = Barlow({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-text",
});
const display = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-display",
});

export const metadata: Metadata = {
  metadataBase: site.url ? new URL(site.url) : undefined,
  title: { default: site.name, template: `%s | ${site.name}` },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f4ec" },
    { media: "(prefers-color-scheme: dark)", color: "#0b110f" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${text.variable} ${display.variable}`}>
      <body>
        <header className="masthead">
          <span className="brand">
            <Logo />
            {site.name}
          </span>
        </header>
        <main>{children}</main>
        <footer className="footer">
          <p>
            Play data and expected points from{" "}
            <a href="https://github.com/nflverse/nflverse-data">nflverse</a> (
            <a href="https://creativecommons.org/licenses/by/4.0/">CC-BY 4.0</a>). Pressure figures
            from <a href="https://www.pro-football-reference.com/">Pro Football Reference</a>.
          </p>
          <p>
            {site.name} is an independent fan site. It is not affiliated with the NFL or its teams.
          </p>
        </footer>
      </body>
    </html>
  );
}
