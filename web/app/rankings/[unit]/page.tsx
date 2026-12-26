import type { Metadata } from "next";
import { DefinitionLinks, Definitions, type Definition } from "@/components/Definitions";
import { RankingTable } from "@/components/RankingTable";
import {
  identity,
  rankings,
  season,
  smallSample,
  teamByCode,
  throughWeek,
  trendFromWeek,
  type UnchartedGame,
} from "@/lib/data";
import { rankingHeadline } from "@/lib/headline";
import { pageMetadata } from "@/lib/metadata";
import { definitionId, MEASURES, SCALE_MEANING, UNITS } from "@/lib/units";
import { UnitTabs } from "./UnitTabs";

type Props = { params: Promise<{ unit: string }> };

// Any other address is the 404 page
export const dynamicParams = false;

export function generateStaticParams() {
  return UNITS.map(({ slug }) => ({ unit: slug }));
}

async function findRanking({ params }: Props) {
  const { unit } = await params;
  const ranking = rankings.find(({ slug }) => slug === unit);
  if (!ranking) throw new Error(`There is no ranking called ${unit}`);
  return ranking;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const ranking = await findRanking(props);
  return pageMetadata(
    `${ranking.label} ranking, ${season} week ${throughWeek}`,
    `${rankingHeadline(ranking)}. All ${ranking.teams.length} teams ranked.`,
  );
}

/** Which games were never charted, and what that changes (D-018). */
function leftOutMeaning(games: UnchartedGame[]): string {
  const weeks = [...new Set(games.map(({ week }) => week))].map((week) => {
    const names = games
      .filter((game) => game.week === week)
      .map(({ away, home }) => `${teamByCode(away).nickname} at ${teamByCode(home).nickname}`);
    return `week ${week}, ${names.join(", ")}`;
  });
  return `Pressures, hits and yards before contact are recorded by people who watch each game. Nobody did that for these: ${weeks.join("; ")}. The source shows zeros for them, so those three numbers leave the games out. Everything else still counts them.`;
}

export default async function RankingPage(props: Props) {
  const ranking = await findRanking(props);
  const { teams } = ranking;
  const last = teams[teams.length - 1];
  const measures = [...ranking.parts, ...ranking.stats];
  const leftOut = ranking.games_left_out;

  const definitions: Definition[] = [
    { id: definitionId("score"), term: "Score", meaning: `${ranking.meaning} ${SCALE_MEANING}` },
    ...measures.map((key) => ({
      id: definitionId(key),
      term: MEASURES[key].label,
      meaning: MEASURES[key].meaning,
    })),
    {
      id: definitionId("trend"),
      term: "Weekly trend",
      meaning: `The score after each week, starting with week ${trendFromWeek}. Each one counts every game up to then.`,
    },
    ...(leftOut.length > 0
      ? [{ id: definitionId("left_out"), term: "Missing pressure numbers", meaning: leftOutMeaning(leftOut) }]
      : []),
  ];

  return (
    <div className="wrap">
      <UnitTabs current={ranking.slug} />

      <section className="opening">
        <p className="when">
          {season} · Through week {throughWeek}
        </p>
        <h1>{rankingHeadline(ranking)}</h1>
        {/* Scores describe how teams have played. Never call one a forecast (D-008) */}
        <p className="lede">
          Their {ranking.subject} rates {teams[0].score} by our score, where 100 is average. The{" "}
          {teamByCode(last.team).nickname} are last at {last.score}. This is how teams have played,
          not a forecast.
        </p>
        {smallSample && <p className="early">{smallSample}</p>}
      </section>

      <RankingTable
        label={ranking.label}
        rows={teams.map((row) => ({ ...identity(teamByCode(row.team)), ...row }))}
        measures={measures}
        season={season}
        throughWeek={throughWeek}
        trendFromWeek={trendFromWeek}
        gamesLeftOut={leftOut.length}
      >
        <DefinitionLinks items={definitions} />
      </RankingTable>

      <Definitions
        items={definitions}
        closing={`${ranking.caution} Read the score as results so far; it does not predict the next game. Teams showing the same score are ordered by the decimals behind it.`}
      />
    </div>
  );
}
