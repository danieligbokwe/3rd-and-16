import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** One team's row in web/data/offensive_line.json, best line first. */
export type LineTeam = {
  rank: number;
  /** Places gained since last week. Negative means places lost. */
  moved: number;
  team: string;
  name: string;
  nickname: string;
  color: string;
  score: number;
  pass_block: number;
  run_block: number;
  /** Percent of dropbacks with pressure allowed. Lower is better. */
  pressure_rate: number;
  /** Percent of runs that improved expected points. */
  run_success_rate: number;
  /** Score after each week, starting at trend_from_week. */
  trend: number[];
};

export type OffensiveLine = {
  season: number;
  through_week: number;
  trend_from_week: number;
  teams: LineTeam[];
};

const FILE = "offensive_line.json";

/** Read the ranking at build time. The build stops if it is missing or empty. */
export function loadOffensiveLine(): OffensiveLine {
  const file = path.join(process.cwd(), "data", FILE);
  const fix = "From the repo root, run: uv run python -m pipeline.site_data";
  if (!existsSync(file)) {
    throw new Error(`web/data/${FILE} is missing. ${fix}`);
  }
  const line: OffensiveLine = JSON.parse(readFileSync(file, "utf8"));
  if (!line.teams?.length) {
    throw new Error(`web/data/${FILE} has no teams in it. ${fix}`);
  }
  return line;
}
