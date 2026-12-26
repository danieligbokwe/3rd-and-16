import type { Metadata } from "next";
import { RankingTable } from "@/components/RankingTable";
import { loadOffensiveLine } from "@/lib/offensive-line";
import { site } from "@/lib/site";
import { count } from "@/lib/words";

const line = loadOffensiveLine();
const [first, second] = line.teams;
const last = line.teams[line.teams.length - 1];
const lead = first.score - second.score;

const margin =
  lead > 0
    ? `${count(lead, "point")} clear of the ${second.nickname}`
    : `just ahead of the ${second.nickname}`;
const headline = `The ${first.nickname} have had the best offensive line, ${margin}`;
const title = `Offensive line ranking, ${line.season} week ${line.through_week}`;
const description = `${headline}. All ${line.teams.length} teams ranked on pass and run blocking.`;

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, siteName: site.name, type: "website", locale: "en_US" },
};

export default function Home() {
  return (
    <>
      <section className="hero">
        <p className="down">
          {line.season} · Week {line.through_week}
        </p>
        <h1>{headline}</h1>
        <p className="lede">
          They score {first.score}, where 100 is average. The {last.nickname} are last at{" "}
          {last.score}. This is how lines have played, not a forecast.
        </p>
      </section>

      <RankingTable line={line} />

      <section className="notes" id="numbers" aria-labelledby="numbers-title">
        <h2 id="numbers-title">What the numbers mean</h2>
        <dl>
          <div>
            <dt>Score</dt>
            <dd>
              Our rating of the whole line. Pass and run blocking count equally. 100 is average and
              15 points is one standard deviation, so 115 is good and 130 is elite.
            </dd>
          </div>
          <div>
            <dt>Pass block</dt>
            <dd>
              How well the quarterback was protected: pressures, sacks and hits allowed, adjusted
              for the defenses faced. Same scale as the score.
            </dd>
          </div>
          <div>
            <dt>Run block</dt>
            <dd>
              How much room runners got: yards credited to the line, yards before contact and
              stuffed runs, adjusted for the defenses faced. Same scale as the score.
            </dd>
          </div>
          <div>
            <dt>Pressure allowed</dt>
            <dd>
              How often the quarterback was pressured when he dropped back to pass. Lower is better.
              Not adjusted for opponent.
            </dd>
          </div>
          <div>
            <dt>Run success</dt>
            <dd>
              How often a run improved the team’s expected points. Quarterback scrambles are left
              out. Not adjusted for opponent.
            </dd>
          </div>
          <div>
            <dt>Weekly trend</dt>
            <dd>
              The score after each week, starting with week {line.trend_from_week}. Each one counts
              every game up to then.
            </dd>
          </div>
        </dl>
        <p>
          Quarterbacks and runners affect these numbers too, so read the score as the line’s results
          so far. It does not predict the next game. Teams showing the same score are ordered by
          the decimals behind it.
        </p>
      </section>
    </>
  );
}
