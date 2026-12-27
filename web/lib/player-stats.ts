/**
 * What the site calls each list of players and each player stat, and what they mean.
 * Safe to use in the browser: nothing here reads a file. Keys match web/data/players.json.
 */

import { EXPECTED_POINTS, oneDecimal, signed, type Direction } from "./units";

export type BoardKey = "passing" | "rushing" | "receiving" | "defense";

type Board = {
  key: BoardKey;
  label: string;
  /** Who is on it, as in "all 91 ___". */
  people: string;
  person: string;
  /**
   * Who exactly that is. "Others", because kickers and linemen have no page yet: a punter's pass on a
   * trick play is on no list (D-026).
   */
  everyone: string;
};

/** The four lists in the order of the front page. Each key is also the page's address. */
export const BOARDS: Board[] = [
  {
    key: "passing",
    label: "Passing",
    people: "passers",
    person: "passer",
    everyone: "every quarterback who has played, and others with a throw",
  },
  {
    key: "rushing",
    label: "Rushing",
    people: "runners",
    person: "runner",
    everyone: "every running back who has played on offense, and others with a carry",
  },
  {
    key: "receiving",
    label: "Receiving",
    people: "receivers",
    person: "receiver",
    everyone: "every receiver and tight end who has played on offense, and others with a target",
  },
  {
    key: "defense",
    label: "Defense",
    people: "defenders",
    person: "defender",
    everyone: "every defender who has played a snap on defense",
  },
];

export const boardPath = (key: BoardKey) => `/players/${key}/`;
export const playerPath = (slug: string) => `/players/${slug}/`;

/** "Jaxon" and "Smith-Njigba", so a long name can take two lines. */
export function splitName(name: string): { first: string; last: string } {
  const [first, ...rest] = name.split(" ");
  return rest.length ? { first, last: rest.join(" ") } : { first: "", last: name };
}

type PlayerStat = {
  /**
   * In a table that is already about this board. "\u00a0" is a space that keeps two words on one
   * line, so a narrow column heading breaks where it reads well.
   */
  label: string;
  /** On its own, as in "leads the league in ___" and "4,016 ___". */
  name: string;
  meaning: string;
  /** A shorter meaning, for the front page. */
  short?: string;
  format: "count" | "half" | "average" | "percent" | "points" | "difference";
  /** Interceptions thrown and sacks taken. */
  fewestIsBest?: boolean;
  /** How often a player was used, which is not something to be good at. */
  isWorkload?: boolean;
};

const MOVED = "moved the points the offense could expect to score. Above zero, it helped.";

export const PLAYER_STATS: Record<BoardKey, Record<string, PlayerStat>> = {
  passing: {
    yards: {
      label: "Yards",
      name: "passing yards",
      meaning: "Yards gained on completed throws, including the run after the catch.",
      format: "count",
    },
    touchdowns: {
      label: "Touchdowns",
      name: "touchdown passes",
      meaning: "Throws caught for a touchdown. Touchdowns a passer runs in count under rushing.",
      format: "count",
    },
    interceptions: {
      label: "Interceptions",
      name: "interceptions thrown",
      meaning: "Throws caught by the other team. Fewest is best.",
      format: "count",
      fewestIsBest: true,
    },
    completions: {
      label: "Completions",
      name: "completions",
      meaning: "Throws caught by a teammate.",
      format: "count",
    },
    attempts: {
      label: "Throws",
      name: "throws",
      meaning: "Every pass thrown, caught or not. A sack is not a throw.",
      format: "count",
      isWorkload: true,
    },
    completion_rate: {
      label: "Completion rate",
      name: "completion rate",
      meaning: "How often a throw was caught by a teammate.",
      format: "percent",
    },
    yards_per_attempt: {
      label: "Yards\u00a0per throw",
      name: "yards per throw",
      meaning: "Passing yards divided by throws.",
      format: "average",
    },
    epa_per_play: {
      label: "Expected points per\u00a0throw",
      name: "expected points per throw",
      meaning: `How much the average throw or sack ${MOVED} ${EXPECTED_POINTS} Analysts call this EPA per play.`,
      short:
        "How much each throw or sack moved the points the offense could expect to score. Analysts call it EPA.",
      format: "points",
    },
    cpoe: {
      label: "Completions over expected",
      name: "completions over expected",
      meaning:
        "How many more throws were caught, out of every 100, than is usual for throws that hard. Below zero means fewer.",
      format: "difference",
    },
    sacks_taken: {
      label: "Sacks taken",
      name: "sacks taken",
      meaning: "Times tackled behind the line while trying to throw. Fewest is best.",
      format: "count",
      fewestIsBest: true,
    },
    touchdown_rate: {
      label: "Touchdown rate",
      name: "touchdown rate",
      meaning: "How often a throw was caught for a touchdown.",
      format: "percent",
    },
    interception_rate: {
      label: "Interception rate",
      name: "interception rate",
      meaning: "How often a throw was caught by the other team. Lowest is best.",
      format: "percent",
      fewestIsBest: true,
    },
    sack_rate: {
      label: "Sack rate",
      name: "sack rate",
      meaning: "How often an attempt to throw ended in a sack. Lowest is best.",
      format: "percent",
      fewestIsBest: true,
    },
  },
  rushing: {
    yards: {
      label: "Yards",
      name: "rushing yards",
      meaning: "Yards gained on runs, minus yards lost on them.",
      format: "count",
    },
    touchdowns: {
      label: "Touchdowns",
      name: "rushing touchdowns",
      meaning: "Runs into the end zone.",
      format: "count",
    },
    carries: {
      label: "Carries",
      name: "carries",
      meaning: "Times this player ran with the ball.",
      format: "count",
      isWorkload: true,
    },
    yards_per_carry: {
      label: "Yards\u00a0per carry",
      name: "yards per carry",
      meaning: "Rushing yards divided by carries.",
      format: "average",
    },
    epa_per_carry: {
      label: "Expected points per\u00a0carry",
      name: "expected points per carry",
      meaning: `How much the average run ${MOVED} Kneel-downs are left out. ${EXPECTED_POINTS} Analysts call this EPA per carry.`,
      short: "How much each run moved the points the offense could expect to score.",
      format: "points",
    },
    runs_of_20: {
      label: "Runs\u00a0of 20+\u00a0yards",
      name: "runs of 20 yards or more",
      meaning: "Runs that gained at least 20 yards.",
      format: "count",
    },
    first_downs: {
      label: "First downs",
      name: "first downs on runs",
      meaning: "Runs that earned the offense a new set of downs.",
      format: "count",
    },
    rushing_yards_per_game: {
      label: "Rushing yards per\u00a0game",
      name: "rushing yards per game",
      meaning: "Rushing yards divided by games played.",
      format: "average",
    },
    first_down_rate: {
      label: "First-down rate",
      name: "first-down rate",
      meaning: "How often a run earned a new set of downs.",
      format: "percent",
    },
    ten_yard_run_rate: {
      label: "Runs of 10+\u00a0yards",
      name: "runs of 10 yards or more",
      meaning: "How often a run gained 10 yards or more.",
      format: "percent",
    },
  },
  receiving: {
    yards: {
      label: "Yards",
      name: "receiving yards",
      meaning: "Yards gained on catches, including the run after the catch.",
      format: "count",
    },
    catches: {
      label: "Catches",
      name: "catches",
      meaning: "Passes caught.",
      format: "count",
    },
    touchdowns: {
      label: "Touchdowns",
      name: "touchdown catches",
      meaning: "Catches that scored a touchdown.",
      format: "count",
    },
    targets: {
      label: "Targets",
      name: "targets",
      meaning: "Passes thrown to this player, caught or not.",
      format: "count",
      isWorkload: true,
    },
    yards_per_catch: {
      label: "Yards\u00a0per catch",
      name: "yards per catch",
      meaning: "Receiving yards divided by catches.",
      format: "average",
    },
    yards_after_catch: {
      label: "Yards\u00a0after the\u00a0catch",
      name: "yards after the catch",
      meaning: "The part of receiving yards gained by running once the ball was caught.",
      format: "count",
    },
    catches_of_20: {
      label: "Catches\u00a0of 20+\u00a0yards",
      name: "catches of 20 yards or more",
      meaning: "Catches that gained at least 20 yards.",
      format: "count",
    },
    epa_per_target: {
      label: "Expected points per\u00a0target",
      name: "expected points per target",
      meaning: `How much the average pass to this player ${MOVED} ${EXPECTED_POINTS} Analysts call this EPA per target.`,
      short: "How much each pass their way moved the points the offense could expect to score.",
      format: "points",
    },
    receiving_yards_per_game: {
      label: "Receiving yards per\u00a0game",
      name: "receiving yards per game",
      meaning: "Receiving yards divided by games played.",
      format: "average",
    },
    catch_rate: {
      label: "Catch rate",
      name: "catch rate",
      meaning: "How often a pass to this player was caught.",
      format: "percent",
    },
    yac_per_catch: {
      label: "Yards\u00a0after each\u00a0catch",
      name: "yards after each catch",
      meaning: "Yards gained by running after the catch, divided by catches.",
      format: "average",
    },
    target_share: {
      label: "Share of targets",
      name: "share of targets",
      meaning: "How much of the team’s passing went to this player, in the games they played.",
      format: "percent",
    },
  },
  defense: {
    sacks: {
      label: "Sacks",
      name: "sacks",
      meaning:
        "Tackles of the passer behind the line, before the throw. Two players who share one get half each.",
      format: "half",
    },
    interceptions: {
      label: "Interceptions",
      name: "interceptions",
      meaning: "Throws by the other team that this player caught.",
      format: "count",
    },
    tackles: {
      label: "Tackles",
      name: "tackles",
      meaning: "Times this player helped bring down the ball carrier, alone or with a teammate.",
      format: "count",
    },
    tackles_for_loss: {
      label: "Tackles\u00a0for loss",
      name: "tackles for loss",
      meaning: "Tackles behind the line, where the offense lost ground.",
      format: "count",
    },
    qb_hits: {
      label: "Quarterback hits",
      name: "quarterback hits",
      meaning: "Times this player hit the passer on a passing play.",
      format: "count",
    },
    passes_defended: {
      label: "Passes broken\u00a0up",
      name: "passes broken up",
      meaning: "Throws knocked away or intercepted.",
      format: "count",
    },
    forced_fumbles: {
      label: "Fumbles forced",
      name: "forced fumbles",
      meaning: "Times this player knocked the ball loose from a runner, passer or receiver.",
      format: "count",
    },
  },
};

export const bestFirst = (board: BoardKey, stat: string): Direction =>
  PLAYER_STATS[board][stat].fewestIsBest ? "ascending" : "descending";

/** What a rank is for: "touchdown passes", "fewest sacks taken". */
export function rankedIn(board: BoardKey, stat: string): string {
  const { name, fewestIsBest } = PLAYER_STATS[board][stat];
  return fewestIsBest ? `fewest ${name}` : name;
}

/**
 * Whether everyone in the league is ranked in a stat, as they are in totals. Someone with one throw
 * could be first in an average or in the fewest interceptions, so those take the minimum.
 */
export function ranksEveryone(board: BoardKey, stat: string): boolean {
  const { format, fewestIsBest } = PLAYER_STATS[board][stat];
  return (format === "count" || format === "half") && !fewestIsBest;
}

/** Whether a player has none of something good. "415th in sacks", level at zero, helps nobody. */
export const hasNone = (board: BoardKey, stat: string, value: number | null): boolean =>
  value === 0 && ranksEveryone(board, stat);

/** A player's number as text. Null means the number is not available, never zero. */
export function formatStat(board: BoardKey, stat: string, value: number | null): string {
  if (value === null) return "Not available";
  switch (PLAYER_STATS[board][stat].format) {
    case "percent":
      return `${value.toFixed(1)}%`;
    case "points":
      return signed(value, 2);
    case "difference":
      return signed(value, 1);
    case "half":
    case "average":
      return oneDecimal(value);
    case "count":
      return wholeNumber(value);
  }
}

/** "4,016", and "−3" with a true minus sign. */
export function wholeNumber(value: number): string {
  return `${value < 0 ? "−" : ""}${Math.abs(value).toLocaleString("en-US")}`;
}

/** The id of a stat's definition on the page. */
export const statId = (board: BoardKey, stat: string) =>
  `what-${board}-${stat.replaceAll("_", "-")}`;
