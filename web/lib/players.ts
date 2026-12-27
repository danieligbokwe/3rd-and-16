import { load, season, stop, teamByCode, throughWeek } from "./data";
import { photoOf } from "./photos";
import { ownFile } from "./player-files";
import { BOARDS, PLAYER_STATS, type BoardKey } from "./player-stats";

export type Stat = {
  value: number | null;
  /**
   * League rank, 1 is best. Null when the player has not reached the minimum to be ranked, and
   * for everything done by a player who is ranked on no list.
   */
  rank: number | null;
};

/** One player's numbers on one board. */
export type BoardStats = {
  /** Reached the board's minimum. On defense, which has none, ranked on one of our lists. */
  qualified: boolean;
  stats: Record<string, Stat>;
};

/**
 * What a player did in one game, for the boards that apply. A board is missing when the player had
 * no throw, carry or target that day. Expected points are null when nothing they did has any.
 */
export type GameNumbers = Partial<Record<BoardKey, Record<string, number | null>>>;

export type PlayerGame = GameNumbers & {
  week: number;
  /** The team they played for that day, which can differ from their team now. */
  team: string;
  opponent: string;
  home: boolean;
  points: number;
  opponent_points: number;
  /** Percent of the team's snaps on offense or defense. 0 is special teams only, null is unknown. */
  snap_share: number | null;
};

export type Player = {
  id: string;
  slug: string;
  name: string;
  /** The last team they played for. */
  team: string;
  number: number | null;
  position: string;
  height: string | null;
  weight: number | null;
  age: number | null;
  college: string | null;
  /** Years of experience, 0 for a rookie. */
  years: number | null;
  games: number;
  /** All regular seasons together, only to put equal matches of the search in order. */
  career: { games: number; yards: number; sacks_and_interceptions: number };
  /** At least the one for the player's position, with zeros where nothing has happened yet. */
  boards: Partial<Record<BoardKey, BoardStats>>;
  /** Every game, read from the player's own file when it is first asked for. */
  readonly weeks: PlayerGame[];
};

/** What it takes to be ranked: so many throws, carries or catches for each game the team has played. */
export type Minimum = { stat: string; per_team_game: number; now: number };

/** A full list of players. */
export type Board = {
  key: BoardKey;
  minimum: Minimum | null;
  /** In column order. The first is the main one. */
  stats: string[];
  /** Everyone with numbers on it, in no order. */
  players: Player[];
  /** Those with the minimum, or a place in the top 25 on defense. Best first by the main stat. */
  ranked: Player[];
};

export type Leader = { player: Player; value: number; rank: number };
type ShortList = {
  board: BoardKey;
  stat: string;
  /** Who is level with the last player shown, but does not fit. */
  level: Player[];
};
/** The best few players at one stat. */
export type LeaderList = ShortList & { leaders: Leader[] };
/** The best few games of the latest week by one stat. */
export type GameList = ShortList & { games: { player: Player; value: number }[] };

type RawPlayer = Omit<Player, "id" | "boards" | "weeks"> & {
  stats: Partial<Record<BoardKey, Record<string, Stat> & { qualified?: unknown }>>;
};
type RawList<Row> = { board: BoardKey; stat: string; players: Row[]; level: string[] };
type PlayersFile = {
  season: number;
  through_week: number;
  boards: { key: BoardKey; minimum: Minimum | null; stats: string[]; players: string[] }[];
  leaders: RawList<{ id: string; value: number; rank: number }>[];
  week_best: RawList<{ id: string; value: number }>[];
  players: Record<string, RawPlayer>;
};

const FILE = "players.json";
const data = load<PlayersFile>(FILE);

if (data.season !== season || data.through_week !== throughWeek) {
  stop(FILE, "and teams.json are from different seasons or weeks");
}

/** A stat the site has no words for must never reach a page as a raw key. */
function checkWords(board: BoardKey, stats: string[]) {
  const unknown = stats.find((stat) => !PLAYER_STATS[board]?.[stat]);
  if (unknown) throw new Error(`lib/player-stats.ts has no words for ${board} ${unknown}`);
}

function readPlayer(id: string, raw: RawPlayer): Player {
  // This stops the build if a team is unknown
  teamByCode(raw.team);

  const { stats: rawBoards, ...player } = raw;
  const boards = Object.fromEntries(
    Object.entries(rawBoards).map(([board, { qualified, ...stats }]) => {
      checkWords(board as BoardKey, Object.keys(stats));
      return [board, { qualified: qualified !== false, stats }];
    }),
  );
  if (!Object.keys(boards).length) stop(FILE, `has no numbers for ${raw.name}`);
  if (!raw.career) stop(FILE, `has no career for ${raw.name}`);
  return {
    ...player,
    id,
    boards,
    get weeks() {
      return ownFile(id).weeks;
    },
  };
}

/** Everyone who has a page: whoever has played on offense or defense this season (D-026). */
export const players: Player[] = Object.entries(data.players).map(([id, raw]) =>
  readPlayer(id, raw),
);
const byId = new Map(players.map((player) => [player.id, player]));

/** Everyone with a photo. */
export const photographed = players.filter((player) => photoOf(player));

if (new Set(players.map(({ slug }) => slug)).size !== players.length) {
  stop(FILE, "gives two players the same address");
}

function playerById(id: string): Player {
  const player = byId.get(id);
  if (!player) stop(FILE, `lists ${id} but has no such player`);
  return player;
}

export const boards: Board[] = BOARDS.map(({ key }) => {
  const board = data.boards.find((one) => one.key === key);
  if (!board?.players.length) stop(FILE, `has no ${key} list`);
  checkWords(key, board.stats);
  return {
    ...board,
    players: players.filter((player) => player.boards[key]),
    ranked: board.players.map(playerById),
  };
});

export function boardByKey(key: BoardKey): Board {
  return boards.find((board) => board.key === key)!;
}

/** The lists that a player has the minimum for. */
export const rankedOn = (player: Player): BoardKey[] =>
  boards.filter(({ ranked }) => ranked.includes(player)).map(({ key }) => key);

/** The front page's lists: three for each board, the main stat first. */
export const leaderLists: LeaderList[] = data.leaders.map(({ board, stat, players: rows, level }) => {
  checkWords(board, [stat]);
  if (!rows.length) stop(FILE, `has nobody leading in ${board} ${stat}`);
  return {
    board,
    stat,
    leaders: rows.map(({ id, value, rank }) => ({ player: playerById(id), value, rank })),
    level: level.map(playerById),
  };
});

export function leadersOf(key: BoardKey): LeaderList[] {
  const lists = leaderLists.filter(({ board }) => board === key);
  if (!lists.length) stop(FILE, `has no ${key} leaders`);
  return lists;
}

export const weekBest: GameList[] = data.week_best.map(({ board, stat, players: rows, level }) => {
  checkWords(board, [stat]);
  return {
    board,
    stat,
    games: rows.map(({ id, value }) => ({ player: playerById(id), value })),
    level: level.map(playerById),
  };
});

/** What each position on offense does first. */
const FIRST_JOB: Record<string, BoardKey> = {
  QB: "passing",
  RB: "rushing",
  HB: "rushing",
  FB: "rushing",
  WR: "receiving",
  TE: "receiving",
};

/** The board a player belongs to first: a quarterback who also qualifies as a runner is a passer. */
export function mainBoard(player: Player): BoardKey {
  const ranked = rankedOn(player);
  const job = FIRST_JOB[player.position];
  // A running back can be ranked only as a receiver and is still a runner first. Someone who plays
  // both ways is with the defenders
  if (job && player.boards[job] && !ranked.includes("defense")) return job;
  // Most players are ranked nowhere. A cornerback with one run on a trick play is a defender
  const boardsOf = Object.keys(player.boards) as BoardKey[];
  return ranked[0] ?? (player.boards.defense ? "defense" : boardsOf[0]);
}

/** Whether the player has a place in the league at anything, which takes being ranked on a list. */
export const hasPlaces = ({ boards: own }: Player) =>
  Object.values(own).some(({ stats }) => Object.values(stats).some(({ rank }) => rank !== null));
