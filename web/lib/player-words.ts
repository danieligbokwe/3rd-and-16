import { formatStat, PLAYER_STATS, wholeNumber, type BoardKey } from "./player-stats";
import {
  boards,
  mainBoard,
  players,
  type Leader,
  type LeaderList,
  type Minimum,
  type Player,
  type PlayerGame,
} from "./players";
import { count, ordinal } from "./words";

const POSITIONS: Record<string, string> = {
  QB: "Quarterback",
  RB: "Running back",
  HB: "Running back",
  FB: "Fullback",
  WR: "Wide receiver",
  TE: "Tight end",
  T: "Offensive tackle",
  OT: "Offensive tackle",
  G: "Guard",
  C: "Center",
  OL: "Offensive lineman",
  DE: "Defensive end",
  DT: "Defensive tackle",
  NT: "Nose tackle",
  DL: "Defensive lineman",
  OLB: "Outside linebacker",
  ILB: "Inside linebacker",
  MLB: "Middle linebacker",
  LB: "Linebacker",
  CB: "Cornerback",
  FS: "Free safety",
  SS: "Strong safety",
  S: "Safety",
  SAF: "Safety",
  DB: "Defensive back",
  K: "Kicker",
  P: "Punter",
  LS: "Long snapper",
};

/** A new code shows as it is rather than stopping the weekly update. */
export const positionWords = (code: string) => POSITIONS[code] ?? code;

/** "Jaxon" and "Smith-Njigba", so a long name can take two lines. */
export function splitName(name: string): { first: string; last: string } {
  const [first, ...rest] = name.split(" ");
  return rest.length ? { first, last: rest.join(" ") } : { first: "", last: name };
}

/** "Burrow", "Burrow and Purdy", "Burrow, Purdy and Love". */
export function listOf(words: string[]): string {
  return words.length < 2
    ? words.join("")
    : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/** "6 ft 1 in, 202 lb", "24 years old", "Ohio State", "3 years in the league". Leaves out what is missing. */
export function facts({ height, weight, age, college, years }: Player): string[] {
  const size = [
    height && height.replace(/^(\d+)-(\d+)$/, "$1 ft $2 in"),
    weight !== null && `${weight} lb`,
  ].filter(Boolean);
  return [
    size.join(", "),
    age !== null && `${age} years old`,
    college && listOf(college.split(/;\s*/)),
    years !== null && (years === 0 ? "Rookie" : `${count(years, "year")} in the league`),
  ].filter((fact): fact is string => Boolean(fact));
}

/** "4,016 passing yards", "1 carry", "half a sack". For things that are counted, not averaged. */
export function amount(value: number, many: string): string {
  const one = many
    .replace("passes broken", "pass broken")
    .replace(/ies$/, "y")
    .replace(/(?<=ch|ss)es$|s$/, "");
  if (value === 0.5) return `half a ${one}`;
  return `${wholeNumber(value)} ${value === 1 ? one : many}`;
}

const nameOf = (board: BoardKey, stat: string) => PLAYER_STATS[board][stat].name;
const names = (leaders: Leader[]) => leaders.map(({ player }) => player.name);

/** "196 throws", the least it takes to be listed right now. */
export function minimumWords(board: BoardKey, { stat, now }: Minimum): string {
  return `${wholeNumber(now)} ${PLAYER_STATS[board][stat].label.toLowerCase()}`;
}

/** Whoever is level at the top. */
const firsts = ({ leaders }: LeaderList) => leaders.filter(({ rank }) => rank === leaders[0].rank);

/** How far first place is ahead of second. Zero when players are level at the top. */
export function lead({ leaders: [first, second] }: LeaderList): number {
  return second ? first.value - second.value : 0;
}

/** "Joe Burrow leads the league in passing yards, 138 clear of Kirk Cousins". */
export function listHeadline(list: LeaderList): string {
  const { board, stat, leaders } = list;
  const top = firsts(list);
  const name = nameOf(board, stat);
  if (top.length > 1) {
    const who = top.length === 2 ? listOf(names(top)) : "Several players";
    return `${who} are level at the top with ${amount(leaders[0].value, name)}`;
  }
  const [first, second, third] = leaders;
  const chaser = second.value === third?.value ? "anyone else" : second.player.name;
  const margin = lead(list);
  return `${first.player.name} leads the league in ${name}, ${margin === 0.5 ? amount(margin, name) : wholeNumber(margin)} clear of ${chaser}`;
}

/** "Joe Burrow and Brock Purdy share the lead with 32 touchdown passes." */
export function leadSentence(list: LeaderList): string {
  const { board, stat, leaders } = list;
  const top = firsts(list);
  const { format, name } = PLAYER_STATS[board][stat];
  const { value } = leaders[0];
  const what =
    format === "points" ? `${formatStat(board, stat, value)} ${name}` : amount(value, name);
  if (top.length === 1) return `${top[0].player.name} leads with ${what}.`;
  // A list stops at five players, so with more than two level there may be others
  return `${top.length === 2 ? listOf(names(top)) : "Several players"} share the lead with ${what} each.`;
}

/** What a player ranks best in: "Nick Bolton ranks best in tackles, 3rd in the league with 139". */
export function answer(player: Player): string {
  const listed = boards.filter((board) => board.players.includes(player)).map(({ key }) => key);
  const ranked = (listed.length ? listed : [mainBoard(player)]).flatMap((board) =>
    Object.entries(player.boards[board]!.stats)
      // Being thrown to a lot is not something to be best at
      .filter(([stat, { rank }]) => rank !== null && !PLAYER_STATS[board][stat].isWorkload)
      .map(([stat, { value, rank }]) => ({ board, stat, value, rank: rank! })),
  );
  if (!ranked.length) return `${player.name} has not played enough to be ranked`;

  const top = Math.min(...ranked.map(({ rank }) => rank));
  const best = ranked.filter(({ rank }) => rank === top);
  const label = ({ board, stat }: (typeof best)[number]) =>
    `${PLAYER_STATS[board][stat].fewestIsBest ? "fewest " : ""}${nameOf(board, stat)}`;
  // "9 sacks" in a sentence, though a table says 9.0
  const only =
    best.length === 1 && formatStat(best[0].board, best[0].stat, best[0].value).replace(/\.0$/, "");

  if (top > 1) {
    const what = listOf(best.slice(0, 2).map(label));
    const where = `${ordinal(top)} in the league`;
    return `${player.name} ranks best in ${what}, ${where}${only ? ` with ${only}` : " in both"}`;
  }
  const isShared = ({ board, stat }: (typeof best)[number]) =>
    players.some((other) => other !== player && other.boards[board]?.stats[stat]?.rank === 1);
  const alone = best.filter((one) => !isShared(one)).map(label);
  const shared = best.filter(isShared).map(label);
  const claims = [
    alone.length && `leads the league in ${listOf(alone)}`,
    shared.length && `shares the ${alone.length ? "" : "league "}lead in ${listOf(shared)}`,
  ].filter(Boolean);
  return `${player.name} ${claims.join(", and ")}${only ? `, with ${only}` : ""}`;
}

/** "Won 27–13", from the player's side. */
export function resultWords({ points, opponent_points: against }: PlayerGame): string {
  const outcome = points === against ? "Tied" : points > against ? "Won" : "Lost";
  return `${outcome} ${points}–${against}`;
}

/** The number a player's games are measured by. */
export type GameStat = { board: BoardKey; stat: string };

/** Yards on offense. On defense, whichever of these the player ranks best in. */
export function gameStat(player: Player): GameStat {
  const board = mainBoard(player);
  if (board !== "defense") return { board, stat: "yards" };
  const { stats } = player.boards.defense!;
  const rank = (stat: string) => stats[stat]?.rank ?? Infinity;
  const [best] = ["sacks", "interceptions", "tackles", "passes_defended"].sort(
    (a, b) => rank(a) - rank(b),
  );
  return { board, stat: best };
}

const NOTHING: Record<BoardKey, string> = {
  passing: "No throws",
  rushing: "No carries",
  receiving: "No targets",
  defense: "Nothing recorded",
};

/** One board's numbers from one game in words, without the one already `shown`. Zeros are left out. */
function boardLine(board: BoardKey, game: PlayerGame, shown?: string): string {
  const numbers = game[board];
  if (!numbers) return NOTHING[board];
  const some = (stat: string, many = stat) =>
    numbers[stat] && stat !== shown ? amount(numbers[stat], many) : "";
  const items = {
    passing: [`${numbers.completions} of ${numbers.attempts}`, some("yards")],
    rushing: [amount(numbers.carries, "carries"), some("yards")],
    receiving: [
      `${amount(numbers.catches, "catches")} on ${amount(numbers.targets, "targets")}`,
      some("yards"),
    ],
    defense: [some("tackles"), some("sacks"), some("passes_defended", "passes broken up")],
  }[board];
  return [...items, some("touchdowns"), some("interceptions")].filter(Boolean).join(", ");
}

/**
 * A player's line in one game, leaving out the number shown beside it. The main board comes first:
 * "28 of 41, 3 touchdowns", then "Rushing: 4 carries, 12 yards".
 */
export function gameLines(player: Player, game: PlayerGame, shown: GameStat): string[] {
  const others = (Object.keys(PLAYER_STATS) as BoardKey[]).filter(
    (board) => board !== shown.board && game[board],
  );
  return [
    boardLine(shown.board, game, shown.stat),
    ...others.map((board) => `${board[0].toUpperCase()}${board.slice(1)}: ${boardLine(board, game)}`),
  ].filter(Boolean);
}
