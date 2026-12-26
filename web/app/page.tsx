import type { Metadata } from "next";
import { BoardLinks } from "@/components/BoardLinks";
import { season, throughWeek } from "@/lib/data";
import { homeMetadata } from "@/lib/metadata";
import { BOARDS } from "@/lib/player-stats";
import { BestGames } from "./BestGames";
import { Leaders } from "./Leaders";
import styles from "./page.module.css";
import { finding, Standout, standout } from "./Standout";

export const metadata: Metadata = homeMetadata(
  `NFL player leaders, ${season} week ${throughWeek}`,
  `${standout.leaders[0].player.name} ${finding}. Who leads the league in passing, rushing, receiving and defense.`,
);

/** The front page is about players only (D-014). */
export default function Home() {
  return (
    <>
      <Standout />
      <div className="wrap">
        <div className={styles.jump}>
          <BoardLinks />
        </div>
        {BOARDS.map((board) => (
          <Leaders key={board.key} board={board} />
        ))}
        <BestGames />
      </div>
    </>
  );
}
