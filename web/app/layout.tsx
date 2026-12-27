import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { Logo } from "@/components/Logo";
import { PageLink } from "@/components/PageLink";
import { Search } from "@/components/Search";
import { SiteTabs } from "@/components/SiteTabs";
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

export const viewport: Viewport = { colorScheme: "light", themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${text.variable} ${display.variable}`}>
      <body>
        <a className="skip" href="#main">
          Skip to the page
        </a>
        <header className="masthead">
          <div className="wrap">
            <PageLink className="brand" href="/">
              <Logo />
            </PageLink>
            <SiteTabs />
            <Search />
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="footer">
          <div className="wrap">
            <p>
              Play data, expected points and expected completions from{" "}
              <a href="https://github.com/nflverse/nflverse-data">nflverse</a> (
              <a href="https://creativecommons.org/licenses/by/4.0/">CC-BY 4.0</a>). Pressure, hits,
              yards before contact and snap counts from{" "}
              <a href="https://www.pro-football-reference.com/">Pro Football Reference</a>.
              Defenders’ positions on the field from{" "}
              <a href="https://nextgenstats.nfl.com/">Next Gen Stats</a>. Schedule and betting lines
              from <a href="https://github.com/nflverse/nfldata">nfldata</a>.
            </p>
            <p>
              Who took each player photo, and its license, is on the page with{" "}
              <PageLink href="/players/photos/">all photos</PageLink>.
            </p>
            <p>
              {site.name} is an independent fan site. It is not affiliated with the NFL or its
              teams.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
