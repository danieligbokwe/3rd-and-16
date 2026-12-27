import { teamByCode } from "@/lib/data";
import type { pageOf } from "@/lib/player-pages";
import { PLAYER_STATS } from "@/lib/player-stats";
import { amount, gameStat } from "@/lib/player-words";
import type { Player } from "@/lib/players";
import { birthday, count, listOf } from "@/lib/words";
import styles from "./page.module.css";

type Props = { player: Player; page: ReturnType<typeof pageOf> };

/** Who the player is, as small glass pills on the band. A fact that is missing is left out. */
export function Facts({ player, page }: Props) {
  const { age, height, weight, college, years } = player;
  const { draft, born, career } = page;
  const { seasons } = career.total;
  const { board, stat } = gameStat(player);
  const total = career.total[board]?.[stat];
  const facts = [
    age !== null && `${age} years old${born ? `, born ${birthday(born)}` : ""}`,
    [
      height?.replace(/^(\d+)-(\d+)$/, "$1 ft $2 in"),
      weight !== null && `${weight} lb`,
    ]
      .filter(Boolean)
      .join(", "),
    college && listOf(college.split(/;\s*/)),
    draft
      ? `Round ${draft.round}, pick ${draft.pick} in ${draft.year}, ${teamByCode(draft.team).nickname}`
      : "Undrafted",
    // A season spent on the bench is not one played, but it does end someone's time as a rookie
    years === 0
      ? "Rookie"
      : `${count(seasons, "season")} played${total ? `, ${amount(total, `career ${PLAYER_STATS[board][stat].name}`)}` : ""}`,
  ];
  return (
    <ul className={styles.facts}>
      {facts.map((fact) => fact && <li key={fact}>{fact}</li>)}
    </ul>
  );
}
