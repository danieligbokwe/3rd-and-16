import assert from "node:assert/strict";
import { test } from "node:test";
import { inOrder } from "./player-order.ts";

// Columns: yards, yards per throw, interceptions thrown
const best = ["descending", "descending", "ascending"] as const;
const starter = { name: "Starter", values: [4000, 7.5, 12], ranks: [1, 2, 2] };
const second = { name: "Second", values: [3000, 7.5, 9], ranks: [2, 1, 1] };
const backup = { name: "Backup", values: [900, 6, 0] };
const oneLuckyThrow = { name: "Lucky", values: [40, 40, 0] };
const noThrow = { name: "No throw", values: [0, null, 0] };
const rows = [noThrow, oneLuckyThrow, second, backup, starter];

const names = (by: number | "name", direction: "ascending" | "descending", rankedFirst = false) =>
  inOrder(rows, { by, direction, best: [...best], rankedFirst }).map(({ name }) => name);

test("in a total everyone mixes in by value", () => {
  assert.deepEqual(names(0, "descending"), ["Starter", "Second", "Backup", "Lucky", "No throw"]);
});

test("one lucky throw does not lead an average, whichever way it is sorted", () => {
  // The starter and the second are level once rounded, and the ranks know who is better
  assert.deepEqual(names(1, "descending", true), ["Second", "Starter", "Lucky", "Backup", "No throw"]);
  assert.deepEqual(names(1, "ascending", true), ["Starter", "Second", "Backup", "Lucky", "No throw"]);
});

test("nobody leads in fewest interceptions by never throwing", () => {
  // Level at none, they go by yards
  assert.deepEqual(names(2, "ascending", true), ["Second", "Starter", "Backup", "Lucky", "No throw"]);
});

test("names run from A to Z and back", () => {
  assert.deepEqual(names("name", "ascending"), ["Backup", "Lucky", "No throw", "Second", "Starter"]);
  assert.deepEqual(names("name", "descending"), ["Starter", "Second", "No throw", "Lucky", "Backup"]);
});
