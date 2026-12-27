import { memo } from "react";
import type { TeamIdentity } from "@/lib/data";
import { formatStat, type BoardKey } from "@/lib/player-stats";
import { PlayerDetails } from "./PlayerDetails";
import { PlayerLink, type PlayerIdentity } from "./PlayerLink";
import styles from "./PlayerTable.module.css";
import shared from "./ranking.module.css";
import { StatBar, type StatScale } from "./StatBar";
import { TeamCode } from "./TeamCode";

/** One player on a full list. There can be a thousand of them, so each is kept small. */
export type PlayerRow = PlayerIdentity & {
  /** A code, so the 32 teams are sent to the browser only once. */
  team: string;
  /** In column order, as are the ranks. */
  values: (number | null)[];
  /** League ranks. Missing altogether for a player below the minimum. */
  ranks?: (number | null)[];
};

/** Stats a tablet has room for beside the main one, as well as the one the list is sorted by. */
export const TABLET_STATS = 2;

export const mainClass = `${shared.score} ${styles.main}`;

/** Stats beyond the first few show on a small screen only while the list is sorted by them. */
export function statClass(column: number, sorted: number) {
  const names = [shared.measure, styles.stat];
  if (column === sorted) names.push(styles.sorted);
  else names.push(shared.wide);
  if (column !== sorted && column > TABLET_STATS) names.push(styles.widest);
  return names.join(" ");
}

type Props = {
  row: PlayerRow;
  board: BoardKey;
  stats: string[];
  team: TeamIdentity;
  scale: StatScale;
  /** The column the list is sorted by, or -1 for the names. */
  sorted: number;
  /** How many columns the details stretch over. None while they are closed. */
  columns: number;
  onToggle: (slug: string) => void;
};

/** Remembered, so that opening one player does not draw the other thousand again. */
export const PlayerTableRow = memo(function PlayerTableRow(props: Props) {
  const { row, board, stats, team, scale, sorted, columns, onToggle } = props;
  const [main, ...others] = stats;
  const isOpen = columns > 0;
  const detailsId = `details-${row.slug}`;
  return (
    <>
      {/* The names are links. Anywhere else on the row opens the details, so a thumb cannot miss. For
        keyboards and screen readers the button at the end does the same job, and its click reaches
        the row. */}
      <tr
        className={shared.row}
        onClick={(event) => {
          if (!(event.target as Element).closest("a")) onToggle(row.slug);
        }}
      >
        {/* Sorted by name, the rank still belongs to the main stat */}
        <td className={styles.rank}>
          {row.ranks?.[Math.max(sorted, 0)] ?? <Dash>Not ranked</Dash>}
        </td>
        <th scope="row" className={styles.player}>
          <div>
            <PlayerLink player={row} colors={team.colors} />
            <TeamCode team={team} />
          </div>
        </th>
        <td className={mainClass}>
          <StatBar value={row.values[0] ?? 0} scale={scale} colors={team.colors}>
            {formatStat(board, main, row.values[0])}
          </StatBar>
        </td>
        {others.map((key, i) => {
          const value = row.values[i + 1];
          return (
            <td key={key} className={statClass(i + 1, sorted)}>
              {value === null ? <Dash>Not available</Dash> : formatStat(board, key, value)}
            </td>
          );
        })}
        <td className={`${shared.more} ${styles.more}`}>
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={isOpen ? detailsId : undefined}
          >
            <span className="sr-only">{row.name} details</span>
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2 4l4 4 4-4" />
            </svg>
          </button>
        </td>
      </tr>
      {isOpen && (
        <tr id={detailsId} className={shared.details}>
          <td colSpan={columns}>
            <PlayerDetails board={board} stats={stats} player={row} team={team} />
          </td>
        </tr>
      )}
    </>
  );
});

/** For a rank or a number the player does not have. The words are read out instead. */
function Dash({ children }: { children: string }) {
  return (
    <>
      <span className={styles.dash} aria-hidden="true">
        –
      </span>
      <span className="sr-only">{children}</span>
    </>
  );
}
