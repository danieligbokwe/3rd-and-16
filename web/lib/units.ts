/**
 * What the site calls each unit score, its columns, and what they mean.
 * Safe to use in the browser: nothing here reads a file.
 *
 * The meanings describe models/unit_scores/weights/ in words. If the weights change, check them.
 */

export type UnitKey = "offensive_line" | "pass_rush" | "defensive_front" | "secondary" | "defense";
type PartKey = "pass_block" | "run_block" | "run_front";
/** Every score a team has: the five units, plus the parts two of them are made from. */
export type ScoreKey = UnitKey | PartKey;

export type Direction = "ascending" | "descending";

/** A column that only some rankings have: a part of the score, or a plain stat beside it. */
type Measure = {
  label: string;
  bestFirst: Direction;
  format: "score" | "percent" | "points";
  meaning: string;
};

const ADJUSTED = "Adjusted for the strength of every opponent faced.";
const PLAIN = "Not adjusted for opponent.";
/** For a stat that sits beside the score without being part of it. */
const OUTSIDE = "Not part of the score, and not adjusted for opponent.";
/** Used wherever expected points first appear. */
export const EXPECTED_POINTS =
  "Expected points are the points a team usually goes on to score from that down, distance and spot.";

export const MEASURES: Record<string, Measure> = {
  pass_block: {
    label: "Pass block",
    bestFirst: "descending",
    format: "score",
    meaning: `How well the quarterback was protected. Mostly pressures and hits allowed, with a small part for sacks. ${ADJUSTED} Same scale as the score.`,
  },
  run_block: {
    label: "Run block",
    bestFirst: "descending",
    format: "score",
    meaning: `How much room runners got. Mostly yards credited to the line (the first 4 of each run in full, the next 6 at half), with small parts for yards before contact and stuffed runs. In this version the stuffed-run part counts slightly the wrong way; a fix is planned. ${ADJUSTED} Same scale as the score.`,
  },
  pass_rush: {
    label: "Pass rush",
    bestFirst: "descending",
    format: "score",
    meaning: `How much the defense bothered the passer: hits, pressures and sacks, in that order of weight. ${ADJUSTED} Same scale as the score.`,
  },
  run_front: {
    label: "Run front",
    bestFirst: "descending",
    format: "score",
    meaning: `How well the front stopped the run: yards credited to the other team’s line, stuffed runs and yards before contact. ${ADJUSTED} Same scale as the score.`,
  },
  pressure_rate_allowed: {
    label: "Pressure allowed",
    bestFirst: "ascending",
    format: "percent",
    meaning: `How often their quarterback was pressured on plays meant to be passes. Lower is better. ${PLAIN}`,
  },
  run_success_rate: {
    label: "Run success",
    bestFirst: "descending",
    format: "percent",
    meaning: `How often a run left the offense with more expected points than before it. ${EXPECTED_POINTS} Quarterback scrambles are left out. ${OUTSIDE}`,
  },
  pressure_rate: {
    label: "Pressure",
    bestFirst: "descending",
    format: "percent",
    meaning: `How often they pressured the quarterback on plays meant to be passes. Higher is better. ${PLAIN}`,
  },
  sack_rate: {
    label: "Sacks",
    bestFirst: "descending",
    format: "percent",
    meaning: `How often they sacked the quarterback on plays meant to be passes. Higher is better. ${PLAIN}`,
  },
  run_success_rate_allowed: {
    label: "Run success allowed",
    bestFirst: "ascending",
    format: "percent",
    meaning: `How often a run against them left the offense with more expected points than before it. ${EXPECTED_POINTS} Quarterback scrambles are left out. Lower is better. ${OUTSIDE}`,
  },
  clean_epa_allowed: {
    label: "Expected points allowed per clean pass",
    bestFirst: "ascending",
    format: "points",
    meaning: `Expected points gained by the offense on each pass when the passer was not sacked or hit. Scrambles count as passes. ${EXPECTED_POINTS} Lower is better, and below zero is excellent. ${PLAIN}`,
  },
  explosive_pass_rate_allowed: {
    label: "Big passes allowed",
    bestFirst: "ascending",
    format: "percent",
    meaning: `How often a pass went for 20 yards or more when the passer was not sacked or hit. Scrambles count as passes. Lower is better. ${PLAIN}`,
  },
  epa_per_play_allowed: {
    label: "Expected points allowed per play",
    bestFirst: "ascending",
    format: "points",
    meaning: `Expected points gained by the offense on each play. ${EXPECTED_POINTS} Lower is better, and below zero means the average play hurt the offense. ${OUTSIDE}`,
  },
};

export type Unit = {
  key: UnitKey;
  slug: string;
  label: string;
  /** As in "the best ___". */
  noun: string;
  /** As in "their ___ rates 135". */
  subject: string;
  /** What it covers, in a few words. */
  about: string;
  meaning: string;
  /** Who else the numbers depend on. */
  caution: string;
};

export const UNITS: Unit[] = [
  {
    key: "offensive_line",
    slug: "offensive-line",
    label: "Offensive line",
    noun: "offensive line",
    subject: "blocking",
    about: "Pass and run blocking",
    meaning: "Our rating of the whole line. Pass and run blocking count equally.",
    caution: "Quarterbacks and runners affect these numbers too.",
  },
  {
    key: "pass_rush",
    slug: "pass-rush",
    label: "Pass rush",
    noun: "pass rush",
    subject: "pass rush",
    about: "Hits, pressures and sacks",
    meaning: `Our rating of how much the defense bothered the passer: hits, pressures and sacks, in that order of weight. ${ADJUSTED}`,
    caution: "Coverage helps a pass rush too, by making the quarterback wait.",
  },
  {
    key: "defensive_front",
    slug: "defensive-front",
    label: "Defensive front",
    noun: "defensive front",
    subject: "front",
    about: "Pass rush and run stopping",
    meaning: "Our rating of the whole front. Rushing the passer and stopping the run count equally.",
    caution: "Coverage and tackling behind the front affect these numbers too.",
  },
  {
    key: "secondary",
    slug: "secondary",
    label: "Secondary",
    noun: "secondary",
    subject: "pass coverage",
    about: "Pass coverage",
    meaning: `Our rating of pass coverage. Mostly expected points allowed when the passer was not sacked or hit, with small parts for gains of 20 yards or more on those plays and for completions above expected, counted on every throw. ${ADJUSTED}`,
    caution:
      "This is the least steady of our scores: pass defense swings a lot from one half of a season to the next.",
  },
  {
    key: "defense",
    slug: "defense",
    label: "Overall defense",
    noun: "overall defense",
    subject: "defense",
    about: "Pressure, run stopping and coverage",
    meaning: `Our rating of the whole defense: pressure, run stopping and coverage together. ${ADJUSTED}`,
    caution: "The score adjusts for opponents and home field, but not for injuries or weather.",
  },
];

export const SCALE_MEANING =
  "100 is average, 115 is good, 130 is elite and 85 is poor. In statistics terms, 15 points is one standard deviation.";

/** "+0.10" or "−0.07", with a true minus sign. A value that rounds to zero has no sign. */
export function signed(value: number, decimals: number): string {
  const digits = Math.abs(value).toFixed(decimals);
  if (Number(digits) === 0) return digits;
  return `${value > 0 ? "+" : "−"}${digits}`;
}

/** "7.8", or "−3.0" with the same minus sign. */
export const oneDecimal = (value: number) => signed(value, 1).replace("+", "");

/** A measure as text. Null means the number is not available, never zero. */
export function formatValue(key: string, value: number | null): string {
  if (value === null) return "Not available";
  const { format } = MEASURES[key];
  if (format === "percent") return `${value.toFixed(1)}%`;
  return format === "points" ? signed(value, 2) : String(value);
}

/** The id of a measure's definition on the page. */
export const definitionId = (key: string) => `what-${key.replaceAll("_", "-")}`;

export const unitPath = (slug: string) => `/rankings/${slug}/`;
