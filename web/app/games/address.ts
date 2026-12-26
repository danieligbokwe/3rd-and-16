import type { GameTeam, ScheduledGame } from "@/lib/games";

/** What the page is showing. It is kept in the address, so any view can be shared. */
export type View =
  | { name: "next" }
  | { name: "results" }
  | { name: "week"; week: number }
  | { name: "team"; team: string };

/** The end of the address for a view: "?week=7", "?team=KC", or nothing for what is next. */
export function searchFor(view: View): string {
  if (view.name === "week") return `?week=${view.week}`;
  if (view.name === "team") return `?team=${view.team}`;
  return view.name === "results" ? "?view=results" : "";
}

/** The view an address asks for. A week or team that does not exist falls back to what is next. */
export function readView(
  search: URLSearchParams,
  games: ScheduledGame[],
  teams: Record<string, GameTeam>,
): View {
  const team = search.get("team")?.toUpperCase() ?? "";
  if (Object.hasOwn(teams, team)) return { name: "team", team };
  const week = Number(search.get("week"));
  if (games.some((game) => game.week === week)) return { name: "week", week };
  return search.get("view") === "results" ? { name: "results" } : { name: "next" };
}

/**
 * Show another view without loading the page again. Next notices the new address by itself.
 * `replace` swaps it for the current one, so the back button skips over it.
 */
export function openView(view: View, { replace = false } = {}) {
  const address = window.location.pathname + searchFor(view);
  if (replace) window.history.replaceState(null, "", address);
  else window.history.pushState(null, "", address);
  window.scrollTo(0, 0);
}
