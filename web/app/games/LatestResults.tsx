import { useState } from "react";
import { Days } from "./Days";
import styles from "./Days.module.css";
import { statusOf, weeksOf, type Schedule } from "./schedule";
import { weekWords } from "./words";

type Props = {
  schedule: Schedule;
  /** Under another headline, rather than as a view of its own. */
  isPartOfPage?: boolean;
};

/** Finished games, the latest first. */
export function LatestResults({ schedule, isPartOfPage = false }: Props) {
  const results = schedule.games
    .filter((game) => statusOf(game, schedule.now) === "final")
    .reverse();
  // The latest week and the one before, then one more for each press of the button
  const [weeksBack, setWeeksBack] = useState(1);
  const firstWeek = (results[0]?.week ?? 0) - weeksBack;
  const earlier = weeksOf(results).findLast(({ week }) => week < firstWeek);
  return (
    <div className={isPartOfPage ? undefined : "wrap"}>
      {!isPartOfPage && (
        <section className="opening">
          <p className="when">{schedule.season}</p>
          <h1>Latest results</h1>
          {results.length === 0 && (
            <p className="lede">No game has a score yet. Results will be here once one does.</p>
          )}
        </section>
      )}
      <Days games={results.filter(({ week }) => week >= firstWeek)} schedule={schedule} />
      {earlier && (
        <button type="button" className={`wide-button ${styles.more}`} onClick={() => setWeeksBack(weeksBack + 1)}>
          Show {weekWords(earlier)}
        </button>
      )}
    </div>
  );
}
