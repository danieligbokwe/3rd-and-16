import { PageLink } from "@/components/PageLink";
import type { ScheduledGame } from "@/lib/games";
import styles from "./Kickoff.module.css";
import type { Schedule } from "./schedule";
import { unitWords } from "./words";

type Props = {
  game: ScheduledGame;
  teams: Schedule["teams"];
  /** What stands between the two ranks. */
  label: string;
};

/**
 * The two facing units furthest apart so far, each under its own team and linked to its ranking.
 * It describes how they have played. Never word it as a prediction (D-008).
 */
export function Mismatch({ game, teams, label }: Props) {
  if (!game.mismatch) return null;
  const { strong, weak } = game.mismatch;
  const [away, home] = strong.team === game.away ? [strong, weak] : [weak, strong];
  const rank = (side: typeof strong) => {
    const { name, rank, href } = unitWords(side);
    return (
      <PageLink href={href}>
        <strong>{rank}</strong> <span className="sr-only">{teams[side.team].nickname}</span>{" "}
        <span>{name}</span>
      </PageLink>
    );
  };
  return (
    <div className={styles.mismatch}>
      {rank(away)}
      <span>{label}</span>
      {rank(home)}
    </div>
  );
}
