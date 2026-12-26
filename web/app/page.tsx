import type { Metadata } from "next";
import { Moved } from "@/components/Moved";
import { PageLink } from "@/components/PageLink";
import { ScoreBar } from "@/components/ScoreBar";
import { ScoreStrip } from "@/components/ScoreStrip";
import { TeamLink, teamPath } from "@/components/TeamLink";
import { TeamPicker } from "@/components/TeamPicker";
import { HelmetSlash, TeamTile } from "@/components/TeamTile";
import { teamBlock } from "@/lib/colors";
import {
  rankings,
  season,
  smallSample,
  teamByCode,
  teams,
  throughWeek,
  type UnitRanking,
} from "@/lib/data";
import { pageMetadata } from "@/lib/metadata";
import { leaderScale } from "@/lib/scale";
import { unitPath } from "@/lib/units";
import { ordinal } from "@/lib/words";
import styles from "./page.module.css";

const TOP = 5;
const CLIMBERS = 6;

/** The lead story: the unit further above average than any other. */
const byLeader = [...rankings].sort((a, b) => b.teams[0].score - a.teams[0].score);
const story = byLeader[0];
const star = teamByCode(story.teams[0].team);
const isAlone = story.teams[0].score > byLeader[1].teams[0].score;
const headline = isAlone
  ? `No unit has stood out like the ${star.nickname} ${story.noun}`
  : `The ${star.nickname} have had the best ${story.noun}`;

const climbers = rankings
  .flatMap((ranking) => ranking.teams.map((row) => ({ ranking, row, moved: row.moved ?? 0 })))
  .filter(({ moved }) => moved > 0)
  .sort((a, b) => b.moved - a.moved || a.row.rank - b.row.rank)
  .slice(0, CLIMBERS);

const topScores = rankings.flatMap((ranking) => ranking.teams.slice(0, TOP));
const scale = leaderScale(topScores.map(({ score }) => score));

export const metadata: Metadata = pageMetadata(
  `NFL unit rankings and team stats, ${season} week ${throughWeek}`,
  `${headline}. All ${teams.length} teams ranked on blocking, pass rush, coverage and defense.`,
);

export default function Home() {
  const [first, second] = story.teams;
  return (
    <>
      <section className={styles.story} style={teamBlock(star.colors)}>
        <HelmetSlash colors={star.colors} />
        <div className={`wrap ${styles.storyWords}`}>
          <p className={styles.when}>
            {season} · Through week {throughWeek}
          </p>
          <h1>{headline}</h1>
          <p className={styles.storyText}>
            It rates {first.score} by our score, where 100 is average.{" "}
            {second.score < first.score
              ? `The ${teamByCode(second.team).nickname} are next at ${second.score}.`
              : `The ${teamByCode(second.team).nickname} are right behind.`}
          </p>
          {smallSample && <p className="early">{smallSample}</p>}
          <p className={styles.storyLinks}>
            <PageLink href={unitPath(story.slug)}>See the {story.noun} ranking</PageLink>
            <PageLink href={teamPath(star.slug)}>All {star.nickname} stats</PageLink>
          </p>
        </div>
      </section>

      <div className="wrap">
        <ScoreStrip ranking={story} />
        <section className={styles.section} aria-labelledby="best-title">
          <h2 id="best-title">The best at every job</h2>
          <p className={styles.intro}>
            Our scores for how each unit has played through week {throughWeek}, adjusted for
            opponents. The yellow line is average, 100. They are not a forecast.
          </p>
          {rankings.map((ranking) => (
            <Leaders key={ranking.key} ranking={ranking} />
          ))}
        </section>

        {climbers.length > 0 && (
          <section className={styles.section} aria-labelledby="climbers-title">
            <h2 id="climbers-title">Climbing fastest since week {throughWeek - 1}</h2>
            <ol className={styles.climbers}>
              {climbers.map(({ ranking, row, moved }) => (
                <li key={`${ranking.key}-${row.team}`}>
                  <span className={styles.climb}>
                    <Moved places={moved} />
                  </span>
                  <TeamLink team={teamByCode(row.team)} />
                  <PageLink className={styles.climbUnit} href={`${unitPath(ranking.slug)}?team=${row.team}`}>
                    {ranking.label}, {ordinal(row.rank + moved)} to {ordinal(row.rank)}
                  </PageLink>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className={styles.section} aria-labelledby="teams-title">
          <h2 id="teams-title">Find your team</h2>
          <TeamPicker heading="h3" />
        </section>
      </div>
    </>
  );
}

/** One unit's leader as a block of its colors, then the next four as bars. */
function Leaders({ ranking }: { ranking: UnitRanking }) {
  const [first, ...others] = ranking.teams.slice(0, TOP);
  return (
    <article className={styles.unit}>
      <div>
        <h3>
          <PageLink href={unitPath(ranking.slug)}>{ranking.label}</PageLink>
        </h3>
        <p className={styles.about}>{ranking.about}</p>
      </div>
      <div className={styles.leader}>
        <TeamTile team={teamByCode(first.team)}>
          <span className={styles.leaderScore}>{first.score}</span>
        </TeamTile>
      </div>
      <ol className={styles.chasers} start={2}>
        {others.map((row) => {
          const team = teamByCode(row.team);
          return (
            <li key={row.team}>
              <span className={styles.place}>{row.rank}</span>
              <TeamLink team={team} />
              <ScoreBar score={row.score} scale={scale} colors={team.colors} />
            </li>
          );
        })}
      </ol>
    </article>
  );
}
