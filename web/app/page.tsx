import type { Metadata } from "next";
import { season, throughWeek } from "@/lib/data";
import { pageMetadata } from "@/lib/metadata";
import { BOARDS } from "@/lib/player-stats";
import { BestGames } from "./BestGames";
import { Leaders } from "./Leaders";
import { finding, Standout, standout } from "./Standout";

export const metadata: Metadata = pageMetadata(
  `NFL player leaders, ${season} week ${throughWeek}`,
  `${standout.leaders[0].player.name} ${finding}. Who leads the league in passing, rushing, receiving and defense.`,
);

/** The front page is about players only (D-014). */
export default function Home() {
  return (
    <>
      <Standout />
      <div className="wrap">
        {BOARDS.map((board) => (
          <Leaders key={board.key} board={board} />
        ))}
        <BestGames />
      </div>
    </>
  );
}
