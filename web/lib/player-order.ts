import type { Direction } from "./units";

/** What a full list is sorted on. The numbers are in column order, and only ranked players have ranks. */
type Listed = { name: string; values: (number | null)[]; ranks?: (number | null)[] };

type Order = {
  /** A column of numbers, or the names. */
  by: number | "name";
  direction: Direction;
  /** The direction that puts the best first, for every column. */
  best: Direction[];
  /** Below the minimum, one lucky throw could lead the league. Those players wait until the end. */
  rankedFirst: boolean;
};

const LAST = 1e6;
const letters = new Intl.Collator("en");
const signOf = (direction: Direction) => (direction === "ascending" ? 1 : -1);

/** A full list in the order a visitor asked for. Missing numbers go last whichever way it runs. */
export function inOrder<Row extends Listed>(rows: Row[], order: Order): Row[] {
  const { by, direction, best, rankedFirst } = order;
  const sign = signOf(direction);
  if (by === "name") return [...rows].sort((a, b) => sign * letters.compare(a.name, b.name));

  // Two averages can look the same once rounded. The ranks still know which is better
  const byRank = (a: Row, b: Row) =>
    sign * signOf(best[by]) * ((a.ranks?.[by] ?? LAST) - (b.ranks?.[by] ?? LAST));
  // Level players go by all of the numbers, from the first column on
  const byTheRest = (a: Row, b: Row) => {
    for (let i = 0; i < best.length; i++) {
      const gap = signOf(best[i]) * ((a.values[i] ?? 0) - (b.values[i] ?? 0));
      if (gap) return gap;
    }
    return letters.compare(a.name, b.name);
  };
  return [...rows].sort(
    (a, b) =>
      (rankedFirst ? Number(!a.ranks) - Number(!b.ranks) : 0) ||
      Number(a.values[by] === null) - Number(b.values[by] === null) ||
      sign * ((a.values[by] ?? 0) - (b.values[by] ?? 0)) ||
      byRank(a, b) ||
      byTheRest(a, b),
  );
}
