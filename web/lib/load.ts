import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

// Imports nothing else from the site, so that load.test.ts can run it without a build.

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
  if (!Number.isInteger(data.season)) stop(file, "has no season");
  // 0 is an answer too: the season has begun, and no week is over yet
  if (!Number.isInteger(data.through_week)) stop(file, "has no through_week");
  return data;
}
