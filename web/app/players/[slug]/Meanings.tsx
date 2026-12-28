import { PLAYER_STATS, type BoardKey } from "@/lib/player-stats";
import styles from "./Meanings.module.css";

/** What the numbers above it mean, opened on request so they do not bury the numbers. */
export function Meanings({ items }: { items: [board: BoardKey, stat: string][] }) {
  return (
    <details className={styles.meanings}>
      <summary>What these numbers mean</summary>
      <dl>
        {items.map(([board, stat]) => (
          <div key={`${board} ${stat}`}>
            <dt>{PLAYER_STATS[board][stat].label}</dt>
            <dd>{PLAYER_STATS[board][stat].meaning}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
