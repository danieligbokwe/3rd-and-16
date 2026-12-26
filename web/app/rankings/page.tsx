import type { Metadata } from "next";
import { PageLink } from "@/components/PageLink";
import { pageMetadata } from "@/lib/metadata";
import { UNITS, unitPath } from "@/lib/units";

export const metadata: Metadata = pageMetadata("Rankings", "Every NFL team ranked, unit by unit.");

/** The section opens on its first ranking. The refresh tag also works when scripts do not run. */
export default function Rankings() {
  const [first] = UNITS;
  return (
    <div className="wrap">
      <meta httpEquiv="refresh" content={`0; url=${unitPath(first.slug)}`} />
      <section className="opening">
        <h1>Rankings</h1>
        <p className="lede">
          <PageLink href={unitPath(first.slug)}>Open the {first.noun} ranking</PageLink>
        </p>
      </section>
    </div>
  );
}
