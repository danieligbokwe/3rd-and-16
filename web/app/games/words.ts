import type { FacingUnit, GameTeam, ScheduledGame } from "@/lib/games";
import { UNITS, unitPath, type UnitKey } from "@/lib/units";
import { longDate, ordinal } from "@/lib/words";
import { dayAfter } from "./schedule";

const ROUNDS = {
  WC: { name: "wild card round", short: "Wild card" },
  DIV: { name: "divisional round", short: "Divisional" },
  CON: { name: "conference championships", short: "Conference" },
  SB: { name: "Super Bowl", short: "Super Bowl" },
};

/** "week 16" or "wild card round", as it reads inside a sentence. */
export function weekWords({ round, week }: ScheduledGame): string {
  return round === "REG" ? `week ${week}` : ROUNDS[round].name;
}

/** The same as a title: "Week 16" or "Wild card round". */
export function weekName(game: ScheduledGame): string {
  const words = weekWords(game);
  return words[0].toUpperCase() + words.slice(1);
}

/** The same where there is little room: "Week 16" or "Wild card". */
export function shortWeekName(game: ScheduledGame): string {
  return game.round === "REG" ? weekName(game) : ROUNDS[game.round].short;
}

/** The round that follows a game's own. Null after the Super Bowl. */
export function roundAfter({ round }: ScheduledGame): string | null {
  const following = { REG: ROUNDS.WC, WC: ROUNDS.DIV, DIV: ROUNDS.CON, CON: ROUNDS.SB, SB: null };
  return following[round]?.name ?? null;
}

/** "Today", "Tomorrow", "Yesterday" or "Sunday, December 27". Both dates are East Coast dates. */
export function dayName(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === dayAfter(today)) return "Tomorrow";
  if (dayAfter(date) === today) return "Yesterday";
  return longDate(date);
}

/** "Sun, Dec 27", for tables. */
export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** The line above the day and time of whatever is next. */
export function nextWords(games: ScheduledGame[]): string {
  const count = games.length;
  // Without a time, all we know is that they are on the same day
  if (!games[0].kickoff) return count === 1 ? "Next game" : `Next ${count} games`;
  return count === 1 ? "Next kickoff" : `Next kickoff, ${count} games at once`;
}

/** "4:30 PM ET", read straight off the file's Eastern time so no visitor's clock can change it. */
export function kickoffTime(kickoff: string | null): string {
  if (!kickoff) return "Time not set yet";
  const [hour, minute] = kickoff.slice(11, 16).split(":");
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? "AM" : "PM"} ET`;
}

const MINUTE = 60_000;

/** Time left as amounts and units, leaving out any that are zero: 1 day, 19 hours, 30 minutes. */
export function timeLeft(milliseconds: number): { amount: number; unit: string }[] {
  const minutes = Math.ceil(milliseconds / MINUTE);
  return [
    { amount: Math.floor(minutes / (24 * 60)), unit: "day" },
    { amount: Math.floor(minutes / 60) % 24, unit: "hour" },
    { amount: minutes % 60, unit: "minute" },
  ]
    .filter(({ amount }) => amount > 0)
    .map(({ amount, unit }) => ({ amount, unit: amount === 1 ? unit : `${unit}s` }));
}

/** "Bengals favored by 8.5", from the betting line. Null when there is no line. */
export function favoriteWords(
  { favorite }: ScheduledGame,
  teams: Record<string, GameTeam>,
): string | null {
  if (!favorite) return null;
  if (!favorite.team) return "Neither team is favored";
  return `${teams[favorite.team].nickname} favored by ${favorite.points}`;
}

/** What each facing unit is called, and the ranking its number comes from. */
const FACING_UNITS: Record<FacingUnit, { name: string; ranking: UnitKey }> = {
  pass_block: { name: "pass blocking", ranking: "offensive_line" },
  run_block: { name: "run blocking", ranking: "offensive_line" },
  pass_rush: { name: "pass rush", ranking: "pass_rush" },
  run_front: { name: "run front", ranking: "defensive_front" },
};

type Side = NonNullable<ScheduledGame["mismatch"]>["strong"];

/** One side of a mismatch: "run blocking", "7th", and a link to that ranking. */
export function unitWords({ team, unit, rank }: Side) {
  const { name, ranking } = FACING_UNITS[unit];
  const { slug } = UNITS.find(({ key }) => key === ranking)!;
  return { name, rank: ordinal(rank), href: `${unitPath(slug)}?team=${team}` };
}

/** How a finished game ended. Only a game that went to overtime can end in a tie. */
export function endingWords({ away_points, home_points, overtime }: ScheduledGame): string {
  if (away_points === home_points) return "Tied after overtime";
  return overtime ? "Final in overtime" : "Final";
}
