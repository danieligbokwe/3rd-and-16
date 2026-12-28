import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { load } from "./load.ts";

// load() reads data/ in the folder the build runs in, so these tests get a folder of their own
const home = process.cwd();
const folder = mkdtempSync(path.join(tmpdir(), "site-data-"));
mkdirSync(path.join(folder, "data"));
process.chdir(folder);
after(() => {
  process.chdir(home);
  rmSync(folder, { recursive: true });
});

function write(contents: object): string {
  writeFileSync(path.join("data", "file.json"), JSON.stringify(contents));
  return "file.json";
}

test("a season without a finished week can be read", () => {
  const data = load(write({ season: 2030, through_week: 0 }));
  assert.deepEqual(data, { season: 2030, through_week: 0 });
});

test("a file that does not say what it covers stops the build", () => {
  assert.throws(() => load(write({ season: 2030 })), /file\.json has no through_week/);
  assert.throws(() => load(write({ season: 2030, through_week: null })), /has no through_week/);
  assert.throws(() => load(write({ through_week: 15 })), /has no season/);
  assert.throws(() => load("nothing.json"), /nothing\.json is missing/);
});
