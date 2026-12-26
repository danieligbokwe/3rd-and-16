import { teamByCode, type UnitRanking } from "./data";
import { count } from "./words";

/** "The Rams have had the best offensive line, 6 points ahead of the Falcons". */
export function rankingHeadline({ teams, noun }: UnitRanking): string {
  const [first, second] = teams;
  const lead = first.score - second.score;
  const next = teamByCode(second.team).nickname;
  // Level scores are ordered by the decimals behind them
  const margin = lead > 0 ? `${count(lead, "point")} ahead of the ${next}` : `just ahead of the ${next}`;
  return `The ${teamByCode(first.team).nickname} have had the best ${noun}, ${margin}`;
}
