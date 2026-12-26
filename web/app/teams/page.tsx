import type { Metadata } from "next";
import { TeamPicker } from "@/components/TeamPicker";
import { season, teams, throughWeek } from "@/lib/data";
import { pageMetadata } from "@/lib/metadata";

export const metadata: Metadata = pageMetadata(
  `All ${teams.length} NFL teams, ${season} week ${throughWeek}`,
  `Scores, overall stats, league ranks and results for every NFL team in ${season}.`,
);

export default function Teams() {
  return (
    <div className="wrap">
      <section className="opening">
        <p className="when">
          {season} · Through week {throughWeek}
        </p>
        <h1>Pick a team</h1>
        <p className="lede">
          Each division is in standings order. Open a team to see what it does best and worst, where
          it ranks, and every result this season.
        </p>
      </section>
      <TeamPicker detailed />
    </div>
  );
}
