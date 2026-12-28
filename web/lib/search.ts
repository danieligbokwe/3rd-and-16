/**
 * Finds players and teams while a visitor types. Safe to use in the browser: nothing here reads a
 * file. app/search.json/route.ts writes the list, and the search loads it once it is opened.
 */

import type { TeamIdentity } from "./data";

export type SearchTeam = TeamIdentity & {
  division: string;
  /** Short names fans type, as in "Niners". They find the team and are never shown. */
  also: string[];
};

export type SearchPlayer = {
  slug: string;
  name: string;
  position: string;
  team: string;
  number: number | null;
  nickname?: string;
};

/** One player in the file: a short list without labels, because there are so many of them. */
type Row = [
  name: string,
  /** The number that ends the address of the page. */
  id: number,
  position: string,
  team: string,
  number: number | null,
  nickname?: string,
];

export type SearchFile = {
  throughWeek: number;
  /** "Quarterback" for "QB". */
  positions: Record<string, string>;
  teams: SearchTeam[];
  /** Best known first, which settles the order of names that match equally well. */
  players: Row[];
  /** What the panel shows before anything is typed: a place in `players`, and what they did. */
  best: [player: number, line: string][];
};

/** "jamarr-chase" for "Ja'Marr Chase", the same way as player_slug in pipeline/players.py. */
const inAddress = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[^ -~]|['.]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** A player as the file keeps it. The address is left out, because `unpack` can rebuild it. */
export function pack({ slug, name, position, team, number, nickname }: SearchPlayer): Row {
  const row: Row = [name, Number(slug.slice(slug.lastIndexOf("-") + 1)), position, team, number];
  if (nickname) row.push(nickname);
  return row;
}

export function unpack([name, id, position, team, number, nickname]: Row): SearchPlayer {
  return { slug: `${inAddress(name)}-${id}`, name, position, team, number, nickname };
}

/** A name as it is compared: only letters and digits, without capitals, accents or marks. */
type Text = {
  letters: string;
  /** Where each of them stands in the name as it is written. */
  at: number[];
  /** Which of them begin a word. "Smith-Njigba" is two words, "Ja'Marr" and "T.J." are one. */
  starts: number[];
};

// Every character is worked out once, because thousands of names share the same few
const plainLetters = new Map<string, string>();

/** The letter or digit in a character: "a" for "Á", " " where a new word begins, "" for a dot. */
function plain(character: string): string {
  let letter = plainLetters.get(character);
  if (letter === undefined) {
    const isGap = /[\s-]/.test(character);
    letter = isGap ? " " : (character.normalize("NFD").toLowerCase().match(/[a-z0-9]/)?.[0] ?? "");
    plainLetters.set(character, letter);
  }
  return letter;
}

function read(written: string): Text {
  const at: number[] = [];
  const starts: number[] = [];
  let letters = "";
  let isNewWord = true;
  for (let i = 0; i < written.length; i++) {
    const letter = plain(written[i]);
    if (letter === " ") {
      isNewWord = true;
    } else if (letter) {
      if (isNewWord) starts.push(letters.length);
      isNewWord = false;
      letters += letter;
      at.push(i);
    }
  }
  return { letters, at, starts };
}

/** One player or one team, ready to be compared. */
type Entry = {
  /** Missing on a team. */
  player?: Row;
  /** The team itself, or the one the player is on. */
  team: SearchTeam;
  name: Text;
  /** Where the last name begins, or "49ers" in "San Francisco 49ers". */
  last: number;
  /** A player's nickname. For a team, its code and then the short names fans type. */
  others: Text[];
  /** What means the team when it is typed in full: "sf", "49ers" or "niners". */
  teamWords: string[];
};

/** Everything to look through, players first: that is who the site is about (D-014). */
export function readList({ players, teams }: SearchFile): Entry[] {
  const byCode = new Map(teams.map((team) => [team.team, team]));
  const teamWords = new Map(
    teams.map(({ team, nickname, also }) => [
      team,
      [team, nickname, ...also].map((word) => read(word).letters),
    ]),
  );
  return [
    ...players.map((player): Entry => {
      const [written, , , code, , nickname] = player;
      return {
        player,
        team: byCode.get(code)!,
        name: read(written),
        last: read(written.slice(0, written.indexOf(" ") + 1)).letters.length,
        others: nickname ? [read(nickname)] : [],
        teamWords: teamWords.get(code)!,
      };
    }),
    ...teams.map((team): Entry => {
      const name = read(team.name);
      const city = read(team.name.slice(0, -team.nickname.length)).letters;
      return {
        team,
        name,
        last: city.length,
        others: [team.team, ...team.also].map(read),
        teamWords: [...teamWords.get(team.team)!, city, name.letters],
      };
    }),
  ];
}

/** Letters that were typed, from one place up to another in a name as it is written. */
export type Span = [from: number, to: number];
/** `other` is in the nickname of a player or the code of a team. */
export type Marks = { name?: Span[]; other?: Span };

function spanOf({ at }: Text, start: number, length: number): Span {
  return [at[start], at[Math.min(start + length, at.length) - 1] + 1];
}

/** What was typed, also as separate words. */
type Typed = Text & { words: string[] };

/** Whether a name fits what was typed, and which letters to mark. */
type Rule = (entry: Entry, typed: Typed) => Marks | undefined;

const beginsAt = (name: Text, start: number | undefined, { letters }: Text): Marks | undefined =>
  start !== undefined && name.letters.startsWith(letters, start)
    ? { name: [spanOf(name, start, letters.length)] }
    : undefined;

const isTeamCode = ({ others }: Entry, { letters }: Text) => others[0].letters === letters;

/** How a name can fit, best first. An entry counts by the first of these that it meets. */
const RULES: Rule[] = [
  // A team in full: "SF", "49ers", "Niners" or "Dallas"
  (entry, typed) => {
    if (entry.player || !entry.teamWords.includes(typed.letters)) return;
    if (isTeamCode(entry, typed)) return { other: [0, entry.team.team.length] };
    return beginsAt(entry.name, 0, typed) ?? beginsAt(entry.name, entry.last, typed) ?? {};
  },
  // The start of a last name, then of a first name, then of any other word
  ({ name, last }, typed) => beginsAt(name, last, typed),
  ({ name }, typed) => beginsAt(name, 0, typed),
  ({ name }, typed) =>
    beginsAt(
      name,
      name.starts.find((start) => name.letters.startsWith(typed.letters, start)),
      typed,
    ),
  // Inside a word. "sf" is not in "Chris Fowler", where the letters only meet across the space
  ({ name }, typed) => {
    const start = name.letters.indexOf(typed.letters);
    const end = start + typed.letters.length;
    const isCut = name.starts.some((word) => word > start && word < end);
    if (start < 0 || (isCut && typed.words.length < 2)) return;
    return beginsAt(name, start, typed);
  },
  // Nicknames, team codes and the short names of teams
  ({ player, others }, typed) => {
    for (const other of others) {
      const start = other.starts.find((word) => other.letters.startsWith(typed.letters, word));
      if (start === undefined) continue;
      // Of a team's short names, only the code is on the page
      const isShown = player || other === others[0];
      return isShown ? { other: spanOf(other, start, typed.letters.length) } : {};
    }
  },
  // Words in any order, and players by their team: "watt tj", "49ers", "jones chiefs"
  ({ name, teamWords }, typed) => {
    const marks: Span[] = [];
    for (const word of typed.words) {
      const start = name.starts.find((place) => name.letters.startsWith(word, place));
      if (start !== undefined) marks.push(spanOf(name, start, word.length));
      else if (!teamWords.includes(word)) return;
    }
    return { name: marks };
  },
];

/** The shortest text that may have a typo in it. Too many names are one letter off shorter ones. */
const TYPO_LENGTH = 4;

/**
 * How many letters of a name were meant when one letter of what was typed is wrong, missing, too
 * many or swapped with the next one, as in "mahommes". 0 when it is further off than that.
 */
function lettersMeant(typed: string, name: string): number {
  let same = 0;
  while (same < typed.length && typed[same] === name[same]) same++;
  const rest = typed.slice(same);
  if (name.startsWith(rest.slice(1), same + 1)) return typed.length;
  if (name.startsWith(rest.slice(1), same)) return typed.length - 1;
  if (name.startsWith(rest, same + 1)) return typed.length + 1;
  const swapped = rest.slice(1, 2) + rest.slice(0, 1) + rest.slice(2);
  return name.startsWith(swapped, same) ? typed.length : 0;
}

const nearlyAt = (name: Text, start: number, { letters }: Text): Marks | undefined => {
  const length = lettersMeant(letters, name.letters.slice(start));
  return length ? { name: [spanOf(name, start, length)] } : undefined;
};

/** Tried only when nothing fits as it was typed. */
const TYPO_RULES: Rule[] = [
  ({ name, last }, typed) => nearlyAt(name, last, typed),
  ({ name }, typed) => {
    for (const start of name.starts) {
      const marks = nearlyAt(name, start, typed);
      if (marks) return marks;
    }
  },
];

type Found = { entry: Entry; rule: number; marks: Marks };

function rank(list: Entry[], typed: Typed, rules: Rule[]): Found[] {
  const found: Found[] = [];
  for (const entry of list) {
    for (let rule = 0; rule < rules.length; rule++) {
      const marks = rules[rule](entry, typed);
      if (!marks) continue;
      found.push({ entry, rule, marks });
      break;
    }
  }
  // Sorting keeps the order of the list among equals, so the better known player stays ahead
  return found.sort((a, b) => a.rule - b.rule);
}

const MOST = 8;
/** Places that teams keep when plenty of players match as well. */
const FOR_TEAMS = 2;

function firstFew(found: Found[]): Found[] {
  const teams = found.filter(({ entry }) => !entry.player).slice(0, FOR_TEAMS);
  const others = found.filter((one) => !teams.includes(one)).slice(0, MOST - teams.length);
  return found.filter((one) => teams.includes(one) || others.includes(one));
}

export type Result = { team: SearchTeam; player?: SearchPlayer; marks: Marks };

/** The best matches first. `isClose` says that nothing is spelled this way and these come close. */
export function search(list: Entry[], query: string): { results: Result[]; isClose: boolean } {
  const text = read(query);
  const { letters, starts } = text;
  if (!letters) return { results: [], isClose: false };
  const words = starts.map((from, i) => letters.slice(from, starts[i + 1]));
  const typed = { ...text, words };
  let found = rank(list, typed, RULES);
  const isClose = !found.length && letters.length >= TYPO_LENGTH;
  if (isClose) found = rank(list, typed, TYPO_RULES);
  return {
    results: firstFew(found).map(({ entry: { player, team }, marks }) => ({
      team,
      player: player && unpack(player),
      marks,
    })),
    isClose: isClose && found.length > 0,
  };
}

/** Whether there is anything to look for. A space or a dot alone is not. */
export const isTyped = (query: string) => read(query).letters !== "";
