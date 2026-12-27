import { DEPTHS, LANES, SIDES } from "@/lib/player-page-words";
import type { RunLane, Spot, ThrowZone } from "@/lib/player-pages";
import { oneDecimal, signed } from "@/lib/units";
import { count } from "@/lib/words";
import { ENOUGH_PLAYS } from "./words";

/** How a part of the field reads against the league. With few plays it is unsure either way. */
export type Look = "better" | "worse" | "unsure" | "empty";

export function look(plays: number, value: number | null, average: number): Look {
  if (!plays || value === null) return "empty";
  if (plays < ENOUGH_PLAYS) return "unsure";
  return value > average ? "better" : "worse";
}

/** "17%", or "<1%" where rounding would hide the only play. */
export function shareWords(plays: number, share: number): string {
  return plays && share < 0.5 ? "<1%" : `${Math.round(share)}%`;
}

const find = <T extends { key: string }>(list: T[], key: string) =>
  list.find((one) => one.key === key)!;

/** "deep on the left", "behind the line in the middle". */
const spotWords = ({ depth, side }: Spot) => `${find(DEPTHS, depth).name} ${find(SIDES, side).name}`;

const againstLeague = (how: Look, usual: string) =>
  how === "unsure"
    ? "too few to judge"
    : `${how === "better" ? "better than" : "not better than"} the league’s ${usual}`;

/** What the picture shows in one part of the field, for screen readers. */
export function zoneWords(zone: ThrowZone, usual: number, play: string): string {
  const { plays, completions, touchdowns, epa } = zone;
  const place = find(SIDES, zone.side).name;
  if (epa === null) return `${place}: no ${play}s`;
  const how = againstLeague(look(plays, epa, usual), signed(usual, 2));
  return `${place}: ${signed(epa, 2)} expected points per ${play}, ${how}. ${completions} of ${plays} caught, ${count(touchdowns, "touchdown")}`;
}

/** The same for one running lane. */
export function laneWords({ lane, plays, share, yards_per_carry: yards }: RunLane, usual: number) {
  const place = find(LANES, lane).label;
  if (yards === null) return `${place}: no runs`;
  const how = againstLeague(look(plays, yards, usual), usual.toFixed(1));
  return `${place}: ${oneDecimal(yards)} yards per carry, ${how}. ${shareWords(plays, share)} of the runs`;
}

/** The part of the field with enough plays that is furthest above the league, if any is. */
function furthestAhead<T extends { plays: number }>(
  rows: T[],
  gain: (row: T, i: number) => number,
): number | null {
  const [best] = rows
    .map((row, i) => ({ i, plays: row.plays, gain: gain(row, i) }))
    .filter(({ plays }) => plays >= ENOUGH_PLAYS)
    .sort((a, b) => b.gain - a.gain);
  return best && best.gain > 0 ? best.i : null;
}

/** Whether any part of the field has enough plays to judge. */
export const hasEnough = (rows: { plays: number }[]) => rows.some(({ plays }) => plays >= ENOUGH_PLAYS);

/** The headline of a throw or target map. */
export function zoneFinding(
  name: string,
  zones: ThrowZone[],
  league: { epa: number }[],
  play: string,
): string {
  if (!hasEnough(zones)) {
    return `No part of the field has ${ENOUGH_PLAYS} ${play}s yet, so this shows where the ball went, not how well it worked.`;
  }
  const best = furthestAhead(zones, ({ epa }, i) => (epa ?? 0) - league[i].epa);
  if (best === null) {
    return `${name} is not above the league average in any part of the field with ${ENOUGH_PLAYS} or more ${play}s.`;
  }
  const { epa } = zones[best];
  return `${name} is furthest above the league average ${spotWords(zones[best])}: ${signed(epa!, 2)} expected points per ${play}, against ${signed(league[best].epa, 2)}.`;
}

/** The headline of a running map. */
export function laneFinding(
  name: string,
  lanes: RunLane[],
  league: { yards_per_carry: number }[],
): string {
  if (!hasEnough(lanes)) {
    return `No lane has ${ENOUGH_PLAYS} runs yet, so this shows where the runs went, not how well they worked.`;
  }
  const best = furthestAhead(
    lanes,
    ({ yards_per_carry: yards }, i) => (yards ?? 0) - league[i].yards_per_carry,
  );
  if (best === null) {
    return `${name} is not above the league average in any lane with ${ENOUGH_PLAYS} or more runs.`;
  }
  const { lane, yards_per_carry: yards } = lanes[best];
  return `${name} is furthest above the league average ${find(LANES, lane).name}: ${yards!.toFixed(1)} yards per carry, against ${league[best].yards_per_carry.toFixed(1)}.`;
}
