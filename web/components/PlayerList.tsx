import type { TeamColor } from "@/lib/colors";
import { positionWords } from "@/lib/player-words";
import type { Player } from "@/lib/players";
import styles from "./PlayerList.module.css";
import { PlayerLink } from "./PlayerLink";

type Props = { players: Player[]; colors: TeamColor[] };

/** Players of one team with their faces and positions, each linked to their page. */
export function PlayerList({ players, colors }: Props) {
  return (
    <ul className={styles.list}>
      {players.map((player) => (
        <li key={player.id}>
          <PlayerLink player={player} colors={colors} withFace />
          <span>{positionWords(player.position)}</span>
        </li>
      ))}
    </ul>
  );
}
