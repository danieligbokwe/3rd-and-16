/** Every unit score uses one scale: 100 is average, 15 points is one standard deviation. */
export const AVERAGE = 100;
const DEVIATION = 15;
/** Scores this close to average are drawn grey. */
export const MIDDLE = 5;

export type Tone = "good" | "bad" | "middle";

export function tone(score: number): Tone {
  if (Math.abs(score - AVERAGE) <= MIDDLE) return "middle";
  return score > AVERAGE ? "good" : "bad";
}

export type Scale = {
  /** Where a score sits, from 0 (left end) to 100 (right end). */
  at: (score: number) => number;
  /** Labelled marks, one per standard deviation. */
  marks: number[];
};

/** A scale with 100 in the center, wide enough for every score given. */
export function scoreScale(scores: number[]): Scale {
  const furthest = Math.max(...scores.map((score) => Math.abs(score - AVERAGE)));
  const reach = Math.max(2 * DEVIATION, furthest) + 5;
  const steps = Math.floor(reach / DEVIATION);
  return {
    at: (score) => ((score - AVERAGE + reach) / (2 * reach)) * 100,
    marks: Array.from({ length: 2 * steps + 1 }, (_, i) => AVERAGE + (i - steps) * DEVIATION),
  };
}
