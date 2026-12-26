"use client";

import { usePathname } from "next/navigation";
import { PageLink } from "./PageLink";

const TABS = [
  { label: "Home", href: "/", section: "/" },
  { label: "Rankings", href: "/rankings/offensive-line/", section: "/rankings/" },
  { label: "Teams", href: "/teams/", section: "/teams/" },
];

/** The main menu. A tab stays marked on every page inside its section. */
export function SiteTabs() {
  const path = usePathname();

  function current({ href, section }: (typeof TABS)[number]) {
    if (path === href) return "page";
    return section !== "/" && path.startsWith(section) ? "true" : undefined;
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
