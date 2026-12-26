"use client";

import { usePathname } from "next/navigation";
import { PageLink } from "./PageLink";

/** The main menu, in Daniel's order (D-014). The front page is the players page. */
const TABS = [
  { label: "Players", href: "/", section: "/players/" },
  { label: "Teams", href: "/teams/", section: "/teams/" },
  { label: "Rankings", href: "/rankings/offensive-line/", section: "/rankings/" },
  { label: "Games", href: "/games/", section: "/games/" },
];

/** A tab stays marked on every page inside its section. */
export function SiteTabs() {
  const path = usePathname();

  function current({ href, section }: (typeof TABS)[number]) {
    if (path === href) return "page";
    return path.startsWith(section) ? "true" : undefined;
  }

  return (
    <nav className="tabs" aria-label="Main">
      {TABS.map((tab) => (
        <PageLink key={tab.href} href={tab.href} aria-current={current(tab)}>
          {tab.label}
        </PageLink>
      ))}
    </nav>
  );
}
