import { cache } from "react";
import { load, season, stop, teamByCode, throughWeek } from "./data";
import type { PlayerPage } from "./player-pages";
import type { PlayerGame } from "./players";

type OwnFile = { season: number; through_week: number; weeks: PlayerGame[] } & PlayerPage;

/**
 * What only a player's own page needs: every game, the career and where the plays went. Everyone who
 * has played has a page (D-026), and all of that together would fill a laptop's memory. So each
 * player has a small file, which is read once for a page that needs it and then forgotten.
 */
export const ownFile = cache((id: string): OwnFile => {
  const file = `player_pages/${id}.json`;
  const data = load<OwnFile>(file);
  if (data.season !== season || data.through_week !== throughWeek) {
    stop(file, "and teams.json are from different seasons or weeks");
  }
  if (!data.weeks?.length) stop(file, "has no games");
  // This stops the build if a team is unknown
  data.weeks.forEach(({ team, opponent }) => [team, opponent].forEach(teamByCode));
  return data;
});
