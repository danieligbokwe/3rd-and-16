import { identity, load, season, stop, teamByCode, teams, throughWeek, type TeamIdentity } from "./data";
import { record } from "./words";

export type Round = "REG" | "WC" | "DIV" | "CON" | "SB";
/** The units that line up against each other on every play. */
export type FacingUnit = "pass_block" | "run_block" | "pass_rush" | "run_front";
type UnitRank = { team: string; unit: FacingUnit; rank: number };

/** One game on the season's schedule, played or not. */
export type ScheduledGame = {
  id: string;
  /** Playoff rounds carry on the count, so the wild card games are in week 19. */
  week: number;
  round: Round;
  /** The day it is played on the East Coast. */
  date: string;
  /** The exact moment, written in Eastern time. Null until the league sets it. */
  kickoff: string | null;
  away: string;
  home: string;
  /** At neither team's own stadium. */
  neutral: boolean;
  stadium: string | null;
  /** Null until the game is final and its score is in. */
  away_points: number | null;
  home_points: number | null;
  overtime: boolean;
  /** The betting line. No team means neither is favored. Null when the game is over or has no line. */
  favorite: { team: string | null; points: number } | null;
  /** The two facing units with the widest gap between their scores so far. Only this week's games. */
  mismatch: { strong: UnitRank; weak: UnitRank } | null;
};

type Games = {
  season: number;
  through_week: number;
  /** Scores are in for every game before this day. */
  scores_before: string;
  games: ScheduledGame[];
};

const FILE = "games.json";
const data = load<Games>(FILE);

if (data.season !== season || data.through_week !== throughWeek) {
  stop(FILE, "and teams.json are from different seasons or weeks");
}
if (!data.scores_before) stop(FILE, "has no scores_before");
if (!data.games?.length) stop(FILE, "has no games");
for (const { id, date, kickoff, away, home } of data.games) {
  // Each of these stops the build if the team is unknown
  teamByCode(away);
  teamByCode(home);
  // The page reads the time straight off this text, so it has to be Eastern
  const isEastern = !kickoff || (kickoff.startsWith(date) && /-0[45]:00$/.test(kickoff));
  if (!isEastern) stop(FILE, `gives the kickoff of ${id} in another time zone`);
}

export const scoresBefore = data.scores_before;

/** A game without a time yet goes after the rest of its day. */
const order = ({ date, kickoff }: ScheduledGame) => kickoff ?? `${date}T99`;

/** Every game of the season, in the order they kick off. */
export const games = [...data.games].sort((a, b) => order(a).localeCompare(order(b)));

export type GameTeam = TeamIdentity & {
  /** Null while a finished game is still missing from it. */
  record: string | null;
};

/** The teams by their codes, with only what the games page needs. */
export const gameTeams: Record<string, GameTeam> = Object.fromEntries(
  teams.map((team) => [
    team.team,
    { ...identity(team), record: team.uncounted_games.length > 0 ? null : record(team.record) },
  ]),
);
