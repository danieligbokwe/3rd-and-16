import type { CSSProperties, ReactNode } from "react";
import { HelmetSlash } from "@/components/TeamTile";
import { jerseyBlock } from "@/components/Jersey";
import type { TeamColor } from "@/lib/colors";
import { season, throughWeek } from "@/lib/data";
import { DEPTHS, LANES, SIDES } from "@/lib/player-page-words";
import { league, type PlayBoard, type RunLane, type ThrowZone } from "@/lib/player-pages";
import { signed } from "@/lib/units";
import { look, LOOK_WORDS, shareWords } from "./zones";
import styles from "./Field.module.css";

/** The end zone, painted with the player's name. It is also the title of the picture. */
function EndZone({ name, colors, children }: { name: string; colors: TeamColor[]; children: ReactNode }) {
  return (
    <caption>
      <span className={styles.end} style={jerseyBlock(colors)}>
        <HelmetSlash colors={colors} />
        <span className={styles.name} style={{ "--letters": name.length } as CSSProperties}>
          {name}
        </span>
        <span className={styles.title}>
          {children} in {season}, through week {throughWeek}
        </span>
      </span>
    </caption>
  );
}

type MapProps = { name: string; colors: TeamColor[] };

/** Every throw or target by where the ball went, on a field seen from behind the offense. */
export function ThrowMap({
  name,
  colors,
  board,
  zones,
}: MapProps & { board: Exclude<PlayBoard, "rushing">; zones: ThrowZone[] }) {
  const play = board === "passing" ? "throw" : "target";
  return (
    <table className={styles.field}>
      <EndZone name={name} colors={colors}>
        {board === "passing" ? "Throws" : "Targets"}
      </EndZone>
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">Yards past the line in the air</span>
          </th>
          {SIDES.map(({ key, label }) => (
            <th key={key} scope="col">
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {DEPTHS.map(({ key: depth, label }) => (
          <tr key={depth} data-depth={depth}>
            <th scope="row">
              <span>{label}</span>
            </th>
            {SIDES.map(({ key: side }) => {
              const i = zones.findIndex((zone) => zone.depth === depth && zone.side === side);
              const { plays, share, epa } = zones[i];
              const usual = league[board][i].epa;
              const how = look(plays, epa, usual);
              return (
                <td key={side}>
                  <div className={styles.zone} data-look={how}>
                    <strong>{epa === null ? "None" : signed(epa, 2)}</strong>
                    {(how === "better" || how === "worse") && (
                      <span>league {signed(usual, 2)}</span>
                    )}
                    {plays > 0 && (
                      <span>
                        {how === "unsure" ? (
                          `${plays} ${plays === 1 ? play : `${play}s`}`
                        ) : (
                          <>
                            {shareWords(plays, share)}
                            <span className={styles.of}> of {play}s</span>
                          </>
                        )}
                      </span>
                    )}
                    <span className="sr-only">{LOOK_WORDS[how]}</span>
                  </div>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The highest bar that fits under the numbers, a little past the first-down line. */
const TALLEST = 10.4;
/** Yards from the line of scrimmage to the end zone in the picture. */
const FIELD = 13;

/** Every run by the lane it went through, as far past the line as the average one got. */
export function RunMap({ name, colors, lanes }: MapProps & { lanes: RunLane[] }) {
  const looks = lanes.map(({ plays, yards_per_carry: yards }, i) =>
    look(plays, yards, league.rushing[i].yards_per_carry),
  );
  const height = (yards: number) => `${(Math.min(TALLEST, Math.max(0, yards)) / FIELD) * 100}%`;
  return (
    <table className={styles.lanes}>
      <EndZone name={name} colors={colors}>
        Runs
      </EndZone>
      <thead>
        <tr>
          <td />
          {LANES.map(({ key, label }) => (
            <th key={key} scope="col" data-lane={key}>
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr className={styles.grass}>
          <th scope="row">
            <span className="sr-only">Yards per carry</span>
          </th>
          {lanes.map(({ lane, yards_per_carry: yards }, i) => (
            <td key={lane}>
              <strong data-look={looks[i]}>{yards === null ? "–" : yards.toFixed(1).replace("-", "−")}</strong>
              <span className="sr-only">
                {LOOK_WORDS[looks[i]]}, which averages {league.rushing[i].yards_per_carry.toFixed(1)}
              </span>
              <span
                className={styles.run}
                data-look={looks[i]}
                style={{ height: height(yards ?? 0) }}
              />
              <span
                className={styles.usual}
                style={{ bottom: height(league.rushing[i].yards_per_carry) }}
              />
            </td>
          ))}
        </tr>
        <tr className={styles.shares}>
          <th scope="row">
            <span className="sr-only">Share of runs</span>
          </th>
          {lanes.map(({ lane, plays, share }) => (
            <td key={lane}>{shareWords(plays, share)}</td>
          ))}
        </tr>
        <tr className={styles.points}>
          <th scope="row">
            <span className="sr-only">Expected points added per run</span>
          </th>
          {lanes.map(({ lane, epa, plays }, i) => (
            <td key={lane}>
              {looks[i] === "unsure"
                ? `${plays} ${plays === 1 ? "run" : "runs"}`
                : epa === null
                  ? "–"
                  : signed(epa, 2)}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}
