import type { CSSProperties } from "react";
import { teamBlock, type TeamColor } from "@/lib/colors";
import { league, type PlayBoard, type pageOf } from "@/lib/player-pages";
import { splitName } from "@/lib/player-stats";
import { mainBoard, type Player } from "@/lib/players";
import { EXPECTED_POINTS } from "@/lib/units";
import { hasEnough, laneFinding, zoneFinding } from "./zones";
import { RunMap, ThrowMap } from "./Maps";
import styles from "./Field.module.css";
import { Section } from "./Section";
import { ENOUGH_PLAYS } from "./words";

type Zones = ReturnType<typeof pageOf>["zones"];

/** What one play is called on each board. */
export const PLAY: Record<PlayBoard, string> = { passing: "throw", receiving: "target", rushing: "run" };

/** The maps worth drawing: the main job, and any other where some part of the field has enough. */
export function fieldBoards(player: Player, zones: Zones): PlayBoard[] {
  const main = mainBoard(player);
  return (Object.keys(zones) as PlayBoard[])
    .filter((board) => board === main || hasEnough(zones[board]!))
    .sort((a, b) => Number(b === main) - Number(a === main));
}

/** Where a player's throws, targets and runs went, and how well each part of the field worked. */
export function Fields({
  player,
  zones,
  colors,
}: {
  player: Player;
  zones: Zones;
  colors: TeamColor[];
}) {
  const boards = fieldBoards(player, zones);
  if (!boards.length) return null;

  const { last } = splitName(player.name);
  const { backgroundColor, color } = teamBlock(colors);
  const hasRuns = boards.includes("rushing");
  const throws = boards.filter((board) => board !== "rushing");
  const plays = boards.map((board) => `${PLAY[board]}s`);
  return (
    <Section id="field" title={`Where the ${plays.join(" and ")} went`}>
      <div
        className={styles.maps}
        style={{ "--team": backgroundColor, "--ink": color } as CSSProperties}
      >
        {boards.map((board) => (
          <div key={board} className={styles.map}>
            {board === "rushing" ? (
              <>
                <p>{laneFinding(last, zones.rushing!, league.rushing)}</p>
                <RunMap name={last} colors={colors} lanes={zones.rushing!} />
              </>
            ) : (
              <>
                <p>{zoneFinding(last, zones[board]!, league[board], PLAY[board])}</p>
                <ThrowMap name={last} colors={colors} board={board} zones={zones[board]!} />
              </>
            )}
          </div>
        ))}
        <ul className={styles.key} aria-label="How to read it">
          <li>
            <span className={styles.zone} data-look="better" />
            Better than the league average there
          </li>
          <li>
            <span className={styles.zone} data-look="worse" />
            The same or worse
          </li>
          <li>
            <span className={styles.zone} data-look="unsure" />
            Fewer than {ENOUGH_PLAYS} plays, too few to judge
          </li>
          <li>
            <hr data-line="start" />
            Where the play starts
          </li>
          <li>
            <hr />
            Ten yards on, a first down
          </li>
          {hasRuns && (
            <li>
              <hr data-line="usual" />
              What the league averages in that lane
            </li>
          )}
          {throws.length > 0 && (
            <li className={styles.words}>
              The big number in each part of the field is the expected points added per{" "}
              {throws.map((board) => PLAY[board]).join(" or ")}, and the percentage is its share of
              them. {EXPECTED_POINTS}
            </li>
          )}
          {hasRuns && (
            <li className={styles.words}>
              The big number in each lane is yards per carry. Below it: the share of the runs, then
              the expected points added per run.
            </li>
          )}
        </ul>
      </div>
    </Section>
  );
}
