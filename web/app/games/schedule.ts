import type { GameTeam, ScheduledGame } from "@/lib/games";

/** Everything the games page shows, and the moment it is shown at. */
export type Schedule = {
  season: number;
  throughWeek: number;
  /** The whole season, in kickoff order. */
  games: ScheduledGame[];
  teams: Record<string, GameTeam>;
  now: number;
  /** False while the page still shows what was written into its HTML. */
  isLive: boolean;
};

// Swedish dates are written 2026-12-27, the same way as the dates in the file
const EASTERN_DATE = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York" });

/** The date on the East Coast, wherever the visitor is. */
export const easternDate = (moment: number) => EASTERN_DATE.format(moment);

export function dayAfter(date: string): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

export type Status = "upcoming" | "kicked off" | "final";

/** Scores arrive once a day, so a game stays "kicked off" until its score is in. */
export function statusOf({ date, kickoff, home_points }: ScheduledGame, now: number): Status {
  if (home_points !== null) return "final";
  const hasStarted = kickoff ? Date.parse(kickoff) <= now : date < easternDate(now);
  return hasStarted ? "kicked off" : "upcoming";
}

/** The next game, along with any others that kick off at the same moment. */
export function nextKickoff(upcoming: ScheduledGame[]): ScheduledGame[] {
  const [first] = upcoming;
  return upcoming.filter(({ date, kickoff }) => date === first.date && kickoff === first.kickoff);
}

/** Splits a sorted list into groups wherever the key changes. */
export function groupBy<T>(items: T[], key: (item: T) => string | null): T[][] {
  const groups: T[][] = [];
  for (const item of items) {
    const group = groups.at(-1);
    if (group && key(group[0]) === key(item)) group.push(item);
    else groups.push([item]);
  }
  return groups;
}

/** One game to stand for each week, in order: the last of that week on the list. */
export function weeksOf(games: ScheduledGame[]): ScheduledGame[] {
  const byWeek = new Map(games.map((game) => [game.week, game]));
  return [...byWeek.values()].sort((a, b) => a.week - b.week);
}

/** Both teams the way the face-off wants them. */
export function sidesOf(game: ScheduledGame, { teams, throughWeek }: Schedule) {
  const { away, home, away_points, home_points, neutral } = game;
  // A record counts every game through the last finished week, so it only fits the week after
  const side = (code: string, points: number | null) => ({
    team: teams[code],
    record: game.week === throughWeek + 1 ? teams[code].record : null,
    points,
  });
  return { away: side(away, away_points), home: side(home, home_points), neutral };
}
