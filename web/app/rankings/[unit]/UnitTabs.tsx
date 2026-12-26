"use client";

import { PageLink } from "@/components/PageLink";
import { useTeamParam } from "@/components/useAddress";
import { UNITS, unitPath } from "@/lib/units";

/** Links between the rankings. The team a visitor picked stays picked. */
export function UnitTabs({ current }: { current: string }) {
  const [team] = useTeamParam();
  return (
    <nav className="pills" aria-label="Rankings">
      {UNITS.map(({ slug, label }) => (
        <PageLink
          key={slug}
          href={unitPath(slug) + (team && `?team=${team}`)}
          aria-current={slug === current ? "page" : undefined}
        >
          {label}
        </PageLink>
      ))}
    </nav>
  );
}
