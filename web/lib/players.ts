import { load, season, stop, teamByCode, throughWeek } from "./data";
import { faceOf } from "./photos";
import { BOARDS, PLAYER_STATS, type BoardKey } from "./player-stats";

export type Stat = {
  value: number | null;
  /** League rank, 1 is best. Null when the player has not reached the minimum to be ranked. */
  rank: number | null;
};

/** One player's numbers on one board. */
export type BoardStats = {
  /** Reached the board's minimum. Always true on defense, which has none. */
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
  /** The address of their small photo. Null without one, and then the number takes its place. */
  face: string | null;
  position: string;
  height: string | null;
  weight: number | null;
  age: number | null;
  college: string | null;
  /** Years of experience, 0 for a rookie. */
  years: number | null;
  games: number;
  boards: Partial<Record<BoardKey, BoardStats>>;
  weeks: PlayerGame[];
};

/** What it takes to be listed: so many throws, carries or catches for each game the team has played. */
export type Minimum = { stat: string; per_team_game: number; now: number };

/** A full list of players, best first by its main stat. */
export type Board = {
  key: BoardKey;
  minimum: Minimum | null;
  /** In column order. The first is the main one. */
  stats: string[];
  players: Player[];
};

export type Leader = { player: Player; value: number; rank: number };
/** The best few players at one stat. */
export type LeaderList = { board: BoardKey; stat: string; leaders: Leader[] };
/** The best few games of the latest week by one stat. */
export type GameList = { board: BoardKey; stat: string; games: { player: Player; value: number }[] };

type RawPlayer = Omit<Player, "id" | "face" | "boards"> & {
  stats: Partial<Record<BoardKey, Record<string, Stat> & { qualified?: unknown }>>;
};
type PlayersFile = {
  season: number;
  through_week: number;
  boards: { key: BoardKey; minimum: Minimum | null; stats: string[]; players: string[] }[];
  leaders: { board: BoardKey; stat: string; players: { id: string; value: number; rank: number }[] }[];
  week_best: { board: BoardKey; stat: string; players: { id: string; value: number }[] }[];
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
  // These stop the build if a team is unknown
  teamByCode(raw.team);
  raw.weeks.forEach(({ team, opponent }) => [team, opponent].forEach(teamByCode));

  const { stats: rawBoards, ...player } = raw;
  const boards = Object.fromEntries(
    Object.entries(rawBoards).map(([board, { qualified, ...stats }]) => {
      checkWords(board as BoardKey, Object.keys(stats));
      return [board, { qualified: qualified !== false, stats }];
    }),
  );
  return { ...player, id, face: faceOf({ id }), boards };
}

/** Everyone who has a page. */
export const players: Player[] = Object.entries(data.players).map(([id, raw]) =>
  readPlayer(id, raw),
);
const byId = new Map(players.map((player) => [player.id, player]));

/** Everyone with a photo. */
export const photographed = players.filter(({ face }) => face);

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
  return { ...board, players: board.players.map(playerById) };
});

export function boardByKey(key: BoardKey): Board {
  return boards.find((board) => board.key === key)!;
}

/** The players a team's lists name: everyone on a full list or with a photo (D-026). */
export const knownPlayers = (team: string) =>
  players.filter(
    (player) =>
      player.team === team &&
      (player.face || boards.some((board) => board.players.includes(player))),
  );

/** The front page's lists: three for each board, the main stat first. */
export const leaderLists: LeaderList[] = data.leaders.map(({ board, stat, players: rows }) => {
  checkWords(board, [stat]);
  if (!rows.length) stop(FILE, `has nobody leading in ${board} ${stat}`);
  return {
    board,
    stat,
    leaders: rows.map(({ id, value, rank }) => ({ player: playerById(id), value, rank })),
  };
});

export function leadersOf(key: BoardKey): LeaderList[] {
  const lists = leaderLists.filter(({ board }) => board === key);
  if (!lists.length) stop(FILE, `has no ${key} leaders`);
  return lists;
}

export const weekBest: GameList[] = data.week_best.map(({ board, stat, players: rows }) => {
  checkWords(board, [stat]);
  return {
    board,
    stat,
    games: rows.map(({ id, value }) => ({ player: playerById(id), value })),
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
  const listed = boards.filter((board) => board.players.includes(player)).map(({ key }) => key);
  const job = FIRST_JOB[player.position];
  // A running back can make only the receiving list and is still a runner first. Someone who plays
  // both ways is listed with the defenders
  if (job && player.boards[job] && !listed.includes("defense")) return job;
  // Someone can be here only for one great game, without being on a full list
  return listed[0] ?? (Object.keys(player.boards)[0] as BoardKey);
}
