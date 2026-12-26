/** "1 point", "6 points", kept together on one line. */
export function count(n: number, noun: string): string {
  return `${n}\u00a0${noun}${n === 1 ? "" : "s"}`;
}

/** "1st", "22nd", "13th". */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const ending = teen ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th");
  return `${n}${ending}`;
}
