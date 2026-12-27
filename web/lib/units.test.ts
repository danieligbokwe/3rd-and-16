import assert from "node:assert/strict";
import { test } from "node:test";
import { oneDecimal, signed } from "./units.ts";

test("numbers below zero have a true minus sign, and zero has none", () => {
  assert.deepEqual([7.84, -3, -0.04, 0].map(oneDecimal), ["7.8", "−3.0", "0.0", "0.0"]);
  assert.deepEqual(
    [0.1, -0.07, -0.001].map((value) => signed(value, 2)),
    ["+0.10", "−0.07", "0.00"],
  );
});
