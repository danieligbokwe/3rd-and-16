import type { Metadata } from "next";
import { Definitions, type Definition } from "@/components/Definitions";
import { PageLink } from "@/components/PageLink";
import { teamPath } from "@/components/TeamLink";
import { HelmetSlash, TeamTile } from "@/components/TeamTile";
import { teamBlock, teamLight } from "@/lib/colors";
import {
  divisions,
  season,
  smallSample,
  teamByCode,
  teams,
  throughWeek,
  type Team,
} from "@/lib/data";
import { pageMetadata } from "@/lib/metadata";
import { TEAM_STATS } from "@/lib/team-stats";
import { definitionId, MEASURES, SCALE_MEANING, type ScoreKey } from "@/lib/units";
import { listOf, longDate, ordinal, record } from "@/lib/words";
import { KeyNumbers } from "./KeyNumbers";
import styles from "./page.module.css";
import { Results } from "./Results";
import { SCORE_ROWS, scoreLabel, Scores, unitWords } from "./Scores";
import { Stats } from "./Stats";
import { MorePlayers, TopPlayers } from "./TopPlayers";

type Props = { params: Promise<{ slug: string }> };

// Any other address is the 404 page
export const dynamicParams = false;

export function generateStaticParams() {
  return teams.map(({ slug }) => ({ slug }));
}

async function findTeam({ params }: Props): Promise<Team> {
  const { slug } = await params;
  const team = teams.find((one) => one.slug === slug);
  if (!team) throw new Error(`There is no team called ${slug}`);
  return team;
}

/** The five jobs that do not overlap. The other scores are made from these. */
const JOBS: [ScoreKey, string][] = [
  ["pass_block", "protecting the quarterback"],
  ["run_block", "blocking for the run"],
  ["pass_rush", "rushing the passer"],
  ["run_front", "stopping the run"],
  ["secondary", "covering passes"],
];

/** What the team has done best and worst of the jobs we rate, by league rank. */
function answer({ nickname, scores }: Team): string {
  const ranks = JOBS.map(([job]) => scores[job].rank);
  const [best, worst] = [Math.min(...ranks), Math.max(...ranks)];
  // Jobs can share a rank, and then each is named: "rushing the passer and stopping the run, both 4th"
  const ranked = (rank: number) => {
    const jobs = JOBS.filter(([job]) => scores[job].rank === rank).map(([, words]) => words);
    const shared = jobs.length > 2 ? "all " : jobs.length === 2 ? "both " : "";
    return `${listOf(jobs)}, ${shared}${ordinal(rank)}`;
  };
  return (
    `Of the five jobs we rate, the ${nickname} have been best at ${ranked(best)} in the league, ` +
    `and worst at ${ranked(worst)}`
  );
}

/** Says which rows of the scores table the answer compares. */
const JOBS_NOTE = `The five are ${listOf(JOBS.map(([job]) => scoreLabel(job).toLowerCase()))}. The other scores below combine them, so they can rank higher or lower.`;

export async function generateMetadata(props: Props): Promise<Metadata> {
  const team = await findTeam(props);
  return pageMetadata(
    `${team.name} stats and ranks, ${season} week ${throughWeek}`,
    `${answer(team)}. Scores, overall stats and every result.`,
  );
}

const DEFINITIONS: Definition[] = [
  {
    id: definitionId("score"),
    term: "Score",
    meaning: `Our rating of one part of a team, within this season. ${SCALE_MEANING}`,
  },
  ...SCORE_ROWS.map(({ key }) => ({
    id: definitionId(key),
    term: scoreLabel(key),
    meaning: unitWords(key)?.meaning ?? MEASURES[key].meaning,
  })),
  ...Object.entries(TEAM_STATS).map(([key, { label, meaning }]) => ({
    id: definitionId(key),
    term: label,
    meaning,
  })),
];

export default async function TeamPage(props: Props) {
  const team = await findTeam(props);
  const { name, nickname, colors, division, next_game: next } = team;
  const city = name.slice(0, name.length - nickname.length).trim();
  const rivals = divisions
    .find((one) => one.name === division)!
    .teams.filter((one) => one.team !== team.team);

  return (
    <div className={styles.page} style={teamLight(colors)}>
      <header className={`lit ${styles.band}`} style={teamBlock(colors)}>
        <span className={styles.letters} aria-hidden="true">
          {team.team}
        </span>
        <HelmetSlash colors={colors} />
        <div className={`wrap ${styles.bandWords}`}>
          <p className={styles.division}>
            {ordinal(team.division_rank)} in the {division}
          </p>
          <h1>
            <span>{city} </span>
            {nickname}
          </h1>
          <p className={styles.record}>
            <strong>{record(team.record)}</strong>{" "}
            <span>
              in {season}, through week {throughWeek}
            </span>
          </p>
          <p className={styles.next}>
            {next ? (
              <>
                Next:{" "}
                <PageLink href={teamPath(teamByCode(next.opponent).slug)}>
                  {next.home ? "against" : "at"} the {teamByCode(next.opponent).nickname}
                </PageLink>{" "}
                <span>on {longDate(next.date)}</span>
              </>
            ) : (
              "No game on the schedule"
            )}
          </p>
        </div>
      </header>

      <div className="wrap">
        <KeyNumbers team={team} />
        <TopPlayers team={team} />

        <section className={styles.answer}>
          <p className={styles.finding}>{answer(team)}.</p>
          <p className={styles.jobs}>{JOBS_NOTE}</p>
          {smallSample && <p className="early">{smallSample}</p>}
        </section>

        <section className={styles.section} aria-labelledby="scores-title">
          <h2 id="scores-title">How each unit has played</h2>
          <div className="card">
            <Scores team={team} />
          </div>
        </section>

        <div className={styles.columns}>
          <section className={styles.section} aria-labelledby="stats-title">
            <h2 id="stats-title">Overall stats</h2>
            <div className="card">
              <Stats team={team} />
            </div>
          </section>
          <section
            className={`${styles.section} ${styles.resultsSection}`}
            aria-labelledby="results-title"
          >
            <h2 id="results-title">Results</h2>
            <div className="card">
              <Results team={team} />
            </div>
          </section>
          <section className={styles.section} aria-labelledby="rivals-title">
            <h2 id="rivals-title">The rest of the {division}</h2>
            <ul className={styles.rivals}>
              {rivals.map((rival) => (
                <li key={rival.team}>
                  <TeamTile team={rival}>{record(rival.record)}</TeamTile>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <MorePlayers team={team} />

        <Definitions
          items={DEFINITIONS}
          closing="Scores are adjusted for opponents; the overall stats are not. Both describe results so far, not what happens next."
        />
      </div>
    </div>
  );
}
