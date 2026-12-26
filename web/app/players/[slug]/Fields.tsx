import type { ReactNode } from "react";
import { DEPTHS, LANES, SIDES } from "@/lib/player-page-words";
import { league, type pageOf, type PlayBoard, type RunLane, type ThrowZone } from "@/lib/player-pages";
import { splitName } from "@/lib/player-stats";
import { mainBoard, type Player } from "@/lib/players";
import { signed } from "@/lib/units";
import { listOf } from "@/lib/words";
import styles from "./Fields.module.css";
import page from "./page.module.css";
import { Section } from "./Section";
import { Switch } from "./Switch";
import { ENOUGH_PLAYS } from "./words";
import { hasEnough, laneFinding, laneWords, look, shareWords, zoneFinding, zoneWords } from "./zones";

type Zones = ReturnType<typeof pageOf>["zones"];

/** What one play is called on each board, and what the picture of them shows. */
export const PLAYS: Record<PlayBoard, { one: string; shown: string; go: string }> = {
  passing: { one: "throw", shown: "throws", go: "go" },
  receiving: { one: "target", shown: "catches", go: "come" },
  rushing: { one: "run", shown: "runs", go: "go" },
};

/** The fields worth drawing: the main job, and any other where some part of it has enough plays. */
function fieldBoards(player: Player, zones: Zones): PlayBoard[] {
  const main = mainBoard(player);
  return (Object.keys(zones) as PlayBoard[])
    .filter((board) => board === main || hasEnough(zones[board]!))
    .sort((a, b) => Number(b === main) - Number(a === main));
}

/** A block of the team's color, tipped back on a wide screen like a camera behind the offense. */
function Field({ children }: { children: ReactNode }) {
  return (
    <div className={styles.scene}>
      <div className={styles.field}>{children}</div>
    </div>
  );
}

/** Every throw or target by where the ball went, seen from behind the offense. */
function ThrowField({ board, zones }: { board: "passing" | "receiving"; zones: ThrowZone[] }) {
  return (
    <Field>
      {DEPTHS.map(({ key: depth, label, name }) => (
        <ul key={depth} className={styles.row} data-depth={depth} aria-label={name}>
          <li className={styles.depth} aria-hidden="true">
            {label}
          </li>
          {SIDES.map(({ key: side }) => {
            const i = zones.findIndex((zone) => zone.depth === depth && zone.side === side);
            const { plays, completions, touchdowns, epa } = zones[i];
            const usual = league[board][i].epa;
            return (
              <li key={side} className={styles.zone} data-look={look(plays, epa, usual)}>
                <span className="sr-only">{zoneWords(zones[i], usual, PLAYS[board].one)}</span>
                <span aria-hidden="true">
                  {epa === null ? (
                    `No ${PLAYS[board].one}s`
                  ) : (
                    <>
                      <strong>{signed(epa, 2)}</strong>
                      <span>
                        {completions}
                        <span className={styles.roomy}> of </span>
                        <span className={styles.tight}>/</span>
                        {plays}
                        {touchdowns > 0 && `, ${touchdowns} TD`}
                      </span>
                      <span>
                        <span className={styles.roomy}>League </span>
                        <span className={styles.tight}>NFL </span>
                        {signed(usual, 2)}
                      </span>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      ))}
      <div className={styles.sides} aria-hidden="true">
        {SIDES.map(({ key, label }) => (
          <span key={key}>{label}</span>
        ))}
      </div>
    </Field>
  );
}

/** Yards from the line of scrimmage to the top of the picture. */
const LENGTH = 13;
/** The longest bar that leaves room for its number. */
const LONGEST = 11;
/** How many yards tall a number is in the picture. */
const NUMBER = 1.9;
const upField = (yards: number) => `${(Math.min(LONGEST, Math.max(0, yards)) / LENGTH) * 100}%`;

/** Every run by the lane it went through, each bar as long as the average gain there. */
function RunField({ lanes }: { lanes: RunLane[] }) {
  return (
    <Field>
      <ol className={styles.lanes}>
        {lanes.map((lane, i) => {
          const { plays, share, yards_per_carry: yards } = lane;
          const usual = league.rushing[i].yards_per_carry;
          const end = Math.max(0, yards ?? 0);
          const isCrossed = usual > end && usual - end < NUMBER;
          return (
            <li key={lane.lane}>
              <span className="sr-only">{laneWords(lane, usual)}</span>
              <span className={styles.lane} aria-hidden="true">
                <span
                  className={styles.run}
                  data-look={look(plays, yards, usual)}
                  style={{ height: upField(end) }}
                />
                <span className={styles.usual} style={{ bottom: upField(usual) }} />
                {/* On its bar, or on the league's line where that would strike it through */}
                <strong style={{ bottom: upField(isCrossed ? usual : end) }}>
                  {yards === null ? "–" : yards.toFixed(1).replace("-", "−")}
                </strong>
              </span>
              <span className={styles.under} aria-hidden="true">
                <b>{LANES[i].label}</b>
                <span>
                  {shareWords(plays, share)}
                  <span className={styles.roomy}> of runs</span>
                </span>
                <span className={styles.roomy}>League {usual.toFixed(1)}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </Field>
  );
}

/** Where a player's throws, catches and runs were, and how well each part of the field worked. */
export function Fields({ player, zones }: { player: Player; zones: Zones }) {
  const boards = fieldBoards(player, zones);
  if (!boards.length) return null;

  const { last } = splitName(player.name);
  const { go } = PLAYS[boards[0]];
  const views = boards.map((board) => {
    const { one, shown } = PLAYS[board];
    const isRun = board === "rushing";
    return {
      key: board,
      label: shown[0].toUpperCase() + shown.slice(1),
      content: (
        <>
          <p className={page.finding}>
            {isRun
              ? laneFinding(last, zones.rushing!, league.rushing)
              : zoneFinding(last, zones[board]!, league[board], one)}
          </p>
          <p className={page.note}>
            {isRun
              ? "Yards per carry in each lane, with a short line at the league’s average."
              : `Expected points per ${one} in each part of the field.`}{" "}
            Bright glass means better than the league there, clear glass means the same or worse. A
            dashed box has fewer than {ENOUGH_PLAYS} {one}s, too few to judge.
          </p>
          {isRun ? (
            <RunField lanes={zones.rushing!} />
          ) : (
            <ThrowField board={board} zones={zones[board]!} />
          )}
        </>
      ),
    };
  });
  return (
    <Section id="field" title={`Where the ${listOf(boards.map((board) => PLAYS[board].shown))} ${go}`}>
      <Switch name="field" label="Show" views={views} />
    </Section>
  );
}
