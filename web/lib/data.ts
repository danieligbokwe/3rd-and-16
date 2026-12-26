import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { TeamColor } from "./colors";
import { MEASURES, UNITS, type ScoreKey, type Unit, type UnitKey } from "./units";

const LEAGUE_SIZE = 32;
/** Scores this early rest on too few games to lean on (docs/UNIT_SCORES.md). */
const SMALL_SAMPLE_WEEKS = 5;

/** One team's row in a unit ranking, best first. */
export type RankedTeam = {
  team: string;
  rank: number;
  /** Places gained since last week, negative for places lost. Null when there is no earlier week. */
  moved: number | null;
  score: number;
  parts: Record<string, number | null>;
  stats: Record<string, number | null>;
  /** Score after each week, starting at trend_from_week. */
  trend: number[];
};

/** Nobody charted it, so pressures, hits and yards before contact go without it (D-018). */
export type UnchartedGame = { week: number; away: string; home: string };

type UnitData = {
  key: UnitKey;
  parts: string[];
  stats: string[];
  games_left_out: UnchartedGame[];
  teams: RankedTeam[];
};
type Rankings = {
  season: number;
  through_week: number;
  trend_from_week: number;
  units: UnitData[];
};
export type UnitRanking = UnitData & Unit;

export type Game = {
  week: number;
  opponent: string;
  home: boolean;
  points: number;
  opponent_points: number;
  result: "W" | "L" | "T";
};

export type TeamStat = {
  key: string;
  group: "offense" | "defense";
  value: number | null;
  rank: number | null;
};

export type Team = {
  team: string;
  slug: string;
  name: string;
  nickname: string;
  conference: string;
  division: string;
  /** All of its main colors, most recognizable first (D-011). */
  colors: TeamColor[];
  record: { wins: number; losses: number; ties: number };
  /** Place in the division, 1 to 4, with the league's tiebreakers (pipeline/standings.py). */
  division_rank: number;
  scores: Record<ScoreKey, { score: number; rank: number }>;
  stats: TeamStat[];
  /** Through through_week. Weeks off are left out. */
  games: Game[];
  /** Final, but in a week that is not complete, so not in the record, stats or scores yet. */
  uncounted_games: Game[];
  /** The first game they have not finished. Null when there is none on the schedule. */
  next_game: { week: number; date: string; opponent: string; home: boolean } | null;
};

type Teams = { season: number; through_week: number; teams: Team[] };

/** What a team needs to be shown and linked anywhere on the site. */
export type TeamIdentity = Pick<Team, "team" | "slug" | "name" | "nickname" | "colors">;

export function stop(file: string, problem: string): never {
  throw new Error(
    `web/data/${file} ${problem}. From the repo root, run: uv run python -m pipeline.site_data`,
  );
}

/** Read one data file at build time. A bad file stops the build, so the live site stays as it was. */
export function load<T extends { season: number; through_week: number }>(file: string): T {
  const full = path.join(process.cwd(), "data", file);
  if (!existsSync(full)) stop(file, "is missing");
  const data: T = JSON.parse(readFileSync(full, "utf8"));
  if (!data.season) stop(file, "has no season");
  if (!data.through_week) stop(file, "has no through_week");
  return data;
}

function checkLeague(file: string, what: string, teams: { team: string }[] | undefined) {
  const found = new Set(teams?.map(({ team }) => team)).size;
  if (found !== LEAGUE_SIZE || teams?.length !== LEAGUE_SIZE) {
    stop(file, `has ${teams?.length ?? 0} teams in ${what}, not ${LEAGUE_SIZE}`);
  }
}

/** A blank score or rank would print as "null" and could put a team in the wrong place. */
function checkScores(file: string, what: string, rows: { score: number; rank: number }[]) {
  const isComplete = rows.every((row) => Number.isFinite(row.score) && Number.isFinite(row.rank));
  if (!isComplete) stop(file, `has a blank score or rank for ${what}`);
}

const RANKINGS_FILE = "rankings.json";
const TEAMS_FILE = "teams.json";

const rankingsData = load<Rankings>(RANKINGS_FILE);
const teamsData = load<Teams>(TEAMS_FILE);

checkLeague(TEAMS_FILE, "it", teamsData.teams);
teamsData.teams.forEach(({ name, scores }) =>
  checkScores(TEAMS_FILE, `the ${name}`, Object.values(scores)),
);
if (
  rankingsData.season !== teamsData.season ||
  rankingsData.through_week !== teamsData.through_week
) {
  stop(RANKINGS_FILE, `and ${TEAMS_FILE} are from different seasons or weeks`);
}

export const season = teamsData.season;
export const throughWeek = teamsData.through_week;
export const trendFromWeek = rankingsData.trend_from_week;
export const teams = teamsData.teams;

/** The five unit rankings, with the words the site uses for them. */
export const rankings: UnitRanking[] = UNITS.map((unit) => {
  const data = rankingsData.units?.find(({ key }) => key === unit.key);
  if (!data) stop(RANKINGS_FILE, `has no ${unit.key} ranking`);
  checkLeague(RANKINGS_FILE, unit.key, data.teams);
  checkScores(RANKINGS_FILE, unit.key, data.teams);
  const unknown = [...data.parts, ...data.stats].find((key) => !MEASURES[key]);
  if (unknown) throw new Error(`lib/units.ts has no words for the ${unknown} column`);
  return { ...unit, ...data };
});

const byCode = new Map(teams.map((team) => [team.team, team]));

export function teamByCode(code: string): Team {
  const team = byCode.get(code);
  if (!team) stop(TEAMS_FILE, `has no team called ${code}`);
  return team;
}

/** The games one team played that nobody charted. */
export function unchartedGames(team: string): UnchartedGame[] {
  // The offensive line uses every charted number, so its list is the full one
  const all = rankings.find(({ key }) => key === "offensive_line")!.games_left_out;
  return all.filter(({ away, home }) => away === team || home === team);
}

/** Only what a client component needs, so each page stays small. */
export function identity({ team, slug, name, nickname, colors }: Team): TeamIdentity {
  return { team, slug, name, nickname, colors };
}

/** AFC then NFC, each East, North, South, West, with every division in standings order. */
export const divisions: { name: string; teams: Team[] }[] = [
  ...new Set(teams.map(({ division }) => division)),
]
  .sort()
  .map((name) => ({
    name,
    teams: teams
      .filter(({ division }) => division === name)
      .sort((a, b) => a.division_rank - b.division_rank),
  }));

/** A caution for the first weeks of a season, or null once there is enough to go on. */
export const smallSample: string | null =
  throughWeek <= SMALL_SAMPLE_WEEKS
    ? `Only ${throughWeek} ${throughWeek === 1 ? "week" : "weeks"} played, so these numbers can still change a lot.`
    : null;

/** One scale for every team page, so a bar means the same length on each of them. */
export const teamScores: number[] = teams.flatMap(({ scores }) =>
  Object.values(scores).map(({ score }) => score),
);
