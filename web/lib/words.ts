/** "1 point", "6 points", kept together on one line. */
export function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

/** "Burrow", "Burrow and Purdy", "Burrow, Purdy and Love". */
export function listOf(words: string[]): string {
  return words.length < 2
    ? words.join("")
    : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/** "1st", "22nd", "13th". */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const ending = teen ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th");
  return `${n}${ending}`;
}

/** "10–4", with ties only when there are some: "9–4–1". */
export function record({ wins, losses, ties }: { wins: number; losses: number; ties: number }) {
  return [wins, losses, ...(ties ? [ties] : [])].join("–");
}

/** "Sunday, December 27" from "2026-12-27". Read as UTC so no time zone moves the day. */
export function longDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** "December 10, 1996" from "1996-12-10". */
export function birthday(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
