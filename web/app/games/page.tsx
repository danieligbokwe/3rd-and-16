import type { Metadata } from "next";
import { Suspense } from "react";
import { Definitions, type Definition } from "@/components/Definitions";
import { season, throughWeek } from "@/lib/data";
import { games, gameTeams, scoresBefore } from "@/lib/games";
import { pageMetadata } from "@/lib/metadata";
import { longDate } from "@/lib/words";
import { GamesView } from "./GamesView";
import { LiveGames } from "./LiveGames";
import styles from "./page.module.css";
import { dayAfter, statusOf } from "./schedule";

export const metadata: Metadata = pageMetadata(
  `NFL schedule and results, ${season}`,
  `Which game is next, who is favored, and every result of the ${season} season, by week or by team.`,
);

/** Early in the morning on the East Coast, before any game that day. */
const writtenAt = Date.parse(`${scoresBefore}T06:00:00Z`);

/** Until the next kickoff or midnight in the East, whichever comes first, the HTML is right. */
const nextGame = games.find((game) => statusOf(game, writtenAt) === "upcoming");
const rightUntil = Math.min(
  Date.parse(`${dayAfter(scoresBefore)}T04:00:00Z`),
  nextGame?.kickoff ? Date.parse(nextGame.kickoff) : Infinity,
);

const WRITTEN = "as-written";
const hideIfOutOfDate = `if (location.search || Date.now() >= ${rightUntil}) document.getElementById("${WRITTEN}").dataset.outOfDate = "";`;

const data = { season, throughWeek, games, teams: gameTeams };

const DEFINITIONS: Definition[] = [
  {
    id: "favored",
    term: "Favored by",
    meaning:
      "The betting line: how many points the favorite is expected to win by. It comes from the betting market, not from us. A game without one has no line yet.",
  },
  {
    id: "mismatch",
    term: "Biggest mismatch",
    meaning: `The widest gap between two units that will face each other: a pass rush and a pass blocking line, or a run front and a run blocking line. Ranks are from our unit scores through week ${throughWeek}. They show how units have played, not what will happen.`,
  },
  {
    id: "record",
    term: "Record",
    meaning: `Wins and losses through week ${throughWeek}, then ties if there are any. Only this week's games show it, because it is out of date for any game after that.`,
  },
  {
    id: "times",
    term: "Times",
    meaning:
      "Every kickoff is in Eastern time (ET), and so are the days, wherever you are reading this.",
  },
  {
    id: "scores",
    term: "Scores",
    meaning: `Scores arrive once a day, not live. This page has every score from before ${longDate(scoresBefore)}.`,
  },
];

export default function Games() {
  return (
    <>
      <Suspense fallback={<AsWritten />}>
        <LiveGames {...data} writtenAt={writtenAt} />
      </Suspense>
      <div className="wrap">
        <Definitions
          items={DEFINITIONS}
          closing="Nothing on this page is a prediction of ours."
        />
      </div>
    </>
  );
}

/**
 * What the HTML holds: the page as it stands on the morning it was written. The live page takes
 * its place as soon as it loads. If the day has moved on, or the address asks for another view,
 * the script hides the old version before anyone sees it change.
 */
function AsWritten() {
  return (
    <div id={WRITTEN} className={styles.asWritten}>
      <script dangerouslySetInnerHTML={{ __html: hideIfOutOfDate }} />
      {/* Without scripts nothing can move "Today" along, so say which day it means */}
      <noscript>
        <p className={`wrap ${styles.writtenOn}`}>As of the morning of {longDate(scoresBefore)}</p>
      </noscript>
      <GamesView schedule={{ ...data, now: writtenAt, isLive: false }} view={{ name: "next" }} />
    </div>
  );
}
