import type { Metadata } from "next";
import { PageLink } from "@/components/PageLink";
import { TeamPicker } from "@/components/TeamPicker";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="wrap">
      <section className="opening">
        <h1>Incomplete. There is no page here</h1>
        <p className="lede">
          The address may be mistyped. Go to the <PageLink href="/">home page</PageLink>, or pick a team.
        </p>
      </section>
      <TeamPicker />
    </div>
  );
}
