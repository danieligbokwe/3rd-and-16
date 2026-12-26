import { EXPECTED_POINTS, signed } from "./units";

type StatWords = { label: string; meaning: string; format: (value: number) => string };

const percent = (value: number) => `${value.toFixed(1)}%`;
const oneDecimal = (value: number) => value.toFixed(1);
const points = (value: number) => signed(value, 2);

/** The overall stats on a team page, in the order they are shown. Keys match web/data/teams.json. */
export const TEAM_STATS: Record<string, StatWords> = {
  points_per_game: {
    label: "Points per game",
    meaning: "From final scores, so points by the defense and special teams count too.",
    format: oneDecimal,
  },
  yards_per_play: {
    label: "Yards per play",
    meaning:
      "Average gain on every run and pass, counting sacks. Kneels and spikes are left out, so it runs about 0.1 above official figures.",
    format: oneDecimal,
  },
  epa_per_play: {
    label: "Expected points per play",
    meaning: `How much the average play helped the offense. ${EXPECTED_POINTS} Analysts call this EPA per play.`,
    format: points,
  },
  epa_per_pass: {
    label: "Expected points per pass",
    meaning: "Expected points per play, on passing plays only. Sacks and quarterback scrambles count as passes.",
    format: points,
  },
  epa_per_run: {
    label: "Expected points per run",
    meaning: "Expected points per play, on running plays only. Quarterback scrambles count as passes, not runs.",
    format: points,
  },
  success_rate: {
    label: "Successful plays",
    meaning: "How often a play left the offense with more expected points than before it.",
    format: percent,
  },
  third_down_rate: {
    label: "Third downs converted",
    meaning:
      "How often a third-down play made a first down or a touchdown by itself, without help from a penalty. Kneels and spikes are left out, so it runs about half a percentage point above official figures.",
    format: percent,
  },
  turnovers_per_game: {
    label: "Turnovers per game",
    meaning:
      "Interceptions and lost fumbles, kicks included. Fewest is best for the offense, and most is best for the defense, which takes them.",
    format: oneDecimal,
  },
};
