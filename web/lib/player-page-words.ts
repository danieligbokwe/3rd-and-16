/** What a player's own page calls things: groups, parts of the field and splits. */

import { PLAYER_STATS, type BoardKey } from "./player-stats";

export type GroupKey = "QB" | "RB" | "WR" | "TE" | "EDGE" | "DL" | "LB" | "CB" | "S";

/** Who a player is compared with, and the board most of the numbers are from. */
export const GROUPS: Record<GroupKey, { people: string; board: BoardKey }> = {
  QB: { people: "quarterbacks", board: "passing" },
  RB: { people: "running backs", board: "rushing" },
  WR: { people: "wide receivers", board: "receiving" },
  TE: { people: "tight ends", board: "receiving" },
  EDGE: { people: "edge rushers", board: "defense" },
  DL: { people: "interior defensive linemen", board: "defense" },
  LB: { people: "linebackers", board: "defense" },
  CB: { people: "cornerbacks", board: "defense" },
  S: { people: "safeties", board: "defense" },
};

/** Which board a comparison's stat is from. Running backs are compared on receiving yards too. */
export function boardWith(group: GroupKey, stat: string): BoardKey {
  const board = [GROUPS[group].board, "receiving" as const].find((key) => PLAYER_STATS[key][stat]);
  if (!board) throw new Error(`lib/player-stats.ts has no words for ${stat}, used for ${group}`);
  return board;
}

/** How many yards a throw went past the line in the air, furthest first, as the field is drawn. */
export const DEPTHS = [
  { key: "deep", label: "20+", name: "deep" },
  { key: "medium", label: "10 to 19", name: "10 to 19 yards out" },
  { key: "short", label: "0 to 9", name: "short" },
  { key: "behind", label: "Behind", name: "behind the line" },
];
export const SIDES = [
  { key: "left", label: "Left", name: "on the left" },
  { key: "middle", label: "Middle", name: "in the middle" },
  { key: "right", label: "Right", name: "on the right" },
];

/** In the order of the data: nearest first, and left to right as the offense sees it. */
export const ZONES = [...DEPTHS]
  .reverse()
  .flatMap(({ key: depth }) => SIDES.map(({ key: side }) => ({ depth, side })));

/** Where a run went, left to right as the offense sees it, named after the blocker there. */
export const LANES = [
  { key: "left_end", label: "Left end", name: "around the left end" },
  { key: "left_tackle", label: "Left tackle", name: "behind the left tackle" },
  { key: "left_guard", label: "Left guard", name: "behind the left guard" },
  { key: "middle", label: "Middle", name: "up the middle" },
  { key: "right_guard", label: "Right guard", name: "behind the right guard" },
  { key: "right_tackle", label: "Right tackle", name: "behind the right tackle" },
  { key: "right_end", label: "Right end", name: "around the right end" },
];

/**
 * The situations a season is split into. Rows with the same `part` add up to the whole season.
 * `when` finishes a sentence, as in "best on first down".
 */
export const SPLITS: Record<string, { part: string; label: string; when: string }> = {
  home: { part: "place", label: "At home", when: "at home" },
  away: { part: "place", label: "Away", when: "away from home" },
  first_down: { part: "down", label: "1st down", when: "on first down" },
  second_down: { part: "down", label: "2nd down", when: "on second down" },
  third_fourth_down: {
    part: "down",
    label: "3rd and 4th",
    when: "on third and fourth down",
  },
  ahead: { part: "score", label: "Ahead", when: "when ahead" },
  level: { part: "score", label: "Level", when: "with the score level" },
  behind: { part: "score", label: "Behind", when: "when behind" },
  first_half: { part: "half", label: "1st half", when: "in the first half" },
  second_half: { part: "half", label: "2nd half", when: "in the second half" },
  red_zone: { part: "red zone", label: "Red zone", when: "in the red zone" },
};

/** A few words under each big number. The full meaning is in lib/player-stats.ts. */
export const BRIEF: Record<BoardKey, Record<string, string>> = {
  passing: {
    yards: "Including the run after the catch",
    touchdowns: "Throws caught for a touchdown",
    interceptions: "Fewest is best",
    completion_rate: "How often a throw was caught",
    yards_per_attempt: "Passing yards divided by throws",
    epa_per_play: "How much each throw or sack helped the offense score",
    cpoe: "Extra catches per 100 throws, given how hard they were",
    sacks_taken: "Fewest is best",
  },
  rushing: {
    yards: "Minus the yards lost on runs",
    touchdowns: "Runs into the end zone",
    carries: "Times running with the ball",
    yards_per_carry: "Rushing yards divided by carries",
    epa_per_carry: "How much each run helped the offense score",
    runs_of_20: "Runs that gained at least 20",
    first_downs: "Runs that earned a new set of downs",
  },
  receiving: {
    yards: "Including the run after the catch",
    catches: "Passes caught",
    touchdowns: "Catches that scored",
    targets: "Passes thrown their way, caught or not",
    yards_per_catch: "Receiving yards divided by catches",
    yards_after_catch: "Gained by running with the ball",
    catches_of_20: "Catches that gained at least 20",
    epa_per_target: "How much each pass their way helped the offense score",
  },
  defense: {
    sacks: "Passer tackled before the throw",
    interceptions: "Throws by the other team caught",
    tackles: "Alone or with a teammate",
    tackles_for_loss: "Where the offense lost ground",
    qb_hits: "Times the passer was hit",
    passes_defended: "Throws knocked away or caught",
    forced_fumbles: "Times the ball was knocked loose",
  },
};
