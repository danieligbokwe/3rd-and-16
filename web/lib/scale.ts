/** Every unit score uses one scale: 100 is average, 15 points is one standard deviation. */
export const AVERAGE = 100;
const DEVIATION = 15;
/** Room past the furthest score, so its bar never touches the edge of the chart. */
const MARGIN = 5;

export type Scale = {
  /** Where a score sits, from 0 (left end) to 100 (right end). */
  at: (score: number) => number;
  /** Labelled marks: average, then one for each standard deviation away from it. */
  marks: number[];
};

function between(low: number, high: number): Scale {
  const first = Math.ceil((low - AVERAGE) / DEVIATION);
  const last = Math.floor((high - AVERAGE) / DEVIATION);
  return {
    at: (score) => ((score - low) / (high - low)) * 100,
    marks: Array.from({ length: last - first + 1 }, (_, i) => AVERAGE + (first + i) * DEVIATION),
  };
}

/** A scale with 100 in the center, wide enough for every score given. */
export function scoreScale(scores: number[]): Scale {
  const furthest = Math.max(...scores.map((score) => Math.abs(score - AVERAGE)));
  const reach = Math.max(2 * DEVIATION, furthest) + MARGIN;
  return between(AVERAGE - reach, AVERAGE + reach);
}

/** A scale that starts at 100, for a list of the best teams, who are nearly always above it. */
export function leaderScale(scores: number[]): Scale {
  // One point of room keeps the whole width of the yellow line on the chart
  return between(Math.min(AVERAGE, ...scores) - 1, Math.max(...scores) + MARGIN);
}
