import { cache } from "react";
import { load, season, stop, teamByCode, throughWeek } from "./data";
import { ownFile } from "./player-files";
import { boardWith, GROUPS, LANES, SPLITS, ZONES, type GroupKey } from "./player-page-words";
import type { BoardKey } from "./player-stats";
import { boardByKey, type Player } from "./players";

// What only a player's own page shows. The front page and the lists never load this file.

/** The boards where the place and the situation of a play are known. */
export type PlayBoard = Exclude<BoardKey, "defense">;

/** A part of the field, seen from behind the offense: how far the ball went and to which side. */
export type Spot = { depth: string; side: string };
export type ThrowZone = Spot & {
  plays: number;
  /** Percent of the player's throws or targets. */
  share: number;
  completions: number;
  yards: number;
  touchdowns: number;
  interceptions: number;
  /** Expected points added per play. Null when no play went there. */
  epa: number | null;
};
export type RunLane = {
  lane: string;
  plays: number;
  share: number;
  yards: number;
  touchdowns: number;
  yards_per_carry: number | null;
  epa: number | null;
};

export type Split = { key: string } & Record<string, number | null>;

export type Compared = {
  group: GroupKey;
  stats: {
    stat: string;
    value: number;
    /** Percent of the others in the group this beats, a tie counting as half. 100 is always best. */
    percentile: number;
    /** Percent of the others who are really behind, and really ahead. The rest are level. */
    beats: number;
    trails: number;
  }[];
};

/** What it takes to be compared at a position, and how much of it the player has. */
export type NotCompared = {
  group: GroupKey;
  stat: string;
  /** Null when the source has no snap count for the player. */
  has: number | null;
  needs: number;
};

/** One season of a career, or all of them together. */
export type CareerLine = { games: number } & Partial<
  Record<BoardKey, Record<string, number | null>>
>;

export type PlayerPage = {
  born: string | null;
  /** Null when no team drafted the player. `pick` counts from the start of the draft. */
  draft: { year: number; round: number; pick: number; team: string } | null;
  first_season: number | null;
  /** Null when the player has not reached the minimum to be compared. */
  compare: Compared | null;
  /** Null when the player is compared, or plays a position without a group. */
  not_compared: NotCompared | null;
  /** Only for boards on which the player has done something, as are the splits. */
  zones: { passing?: ThrowZone[]; receiving?: ThrowZone[]; rushing?: RunLane[] };
  splits: Partial<Record<PlayBoard, Split[]>>;
  penalties: { count: number; yards: number; types: { type: string; count: number; yards: number }[] };
  career: {
    /** Newest first. */
    seasons: (CareerLine & { season: number; team: string })[];
    total: CareerLine & { seasons: number };
  };
};

type PagesFile = {
  season: number;
  through_week: number;
  groups: Record<
    GroupKey,
    { size: number; minimum: { stat: string; per_team_game?: number; at_least?: number } }
  >;
  league: {
    passing: (Spot & { share: number; epa: number })[];
    receiving: (Spot & { share: number; epa: number })[];
    rushing: { lane: string; share: number; yards_per_carry: number; epa: number }[];
  };
};

const FILE = "player_pages.json";
const data = load<PagesFile>(FILE);

if (data.season !== season || data.through_week !== throughWeek) {
  stop(FILE, "and teams.json are from different seasons or weeks");
}

/** Who a player is compared with, and what it takes to be one of them. */
export const groups = data.groups;
/** The league average in every part of the field. */
export const league = data.league;

const spotOf = ({ depth, side }: Spot) => `${depth} ${side}`;

/** The pictures place every zone and lane by its position in the list, so none may be missing. */
function checkField(who: string, { passing, receiving, rushing }: PlayerPage["zones"]) {
  for (const zones of [passing, receiving]) {
    if (zones && zones.map(spotOf).join() !== ZONES.map(spotOf).join()) {
      stop(FILE, `does not have the 12 parts of the field in order for ${who}`);
    }
  }
  if (rushing && rushing.map(({ lane }) => lane).join() !== LANES.map(({ key }) => key).join()) {
    stop(FILE, `does not have the 7 running lanes in order for ${who}`);
  }
}

function checkPage({ name }: Player, page: PlayerPage): PlayerPage {
  checkField(name, page.zones);
  for (const { key } of Object.values(page.splits).flat()) {
    if (!SPLITS[key]) throw new Error(`lib/player-page-words.ts has no words for the ${key} split`);
  }
  if (page.compare) {
    const { group, stats } = page.compare;
    if (!groups[group]) stop(FILE, `compares ${name} with ${group}, which is not a group`);
    // This stops the build if a stat has no words
    stats.forEach(({ stat }) => boardWith(group, stat));
    if (stats.some(({ beats, trails }) => beats === undefined || trails === undefined)) {
      stop(FILE, `does not say how many others ${name} beats and trails`);
    }
  }
  if (!page.compare && page.not_compared === undefined) {
    stop(FILE, `does not say why ${name} is compared with nobody`);
  }
  if (!page.career.seasons.length) stop(FILE, `has no seasons for ${name}`);
  // These stop the build if a team is unknown
  page.career.seasons.forEach(({ team }) => teamByCode(team));
  if (page.draft) teamByCode(page.draft.team);
  return page;
}

for (const key of Object.keys(groups) as GroupKey[]) {
  if (!GROUPS[key]) throw new Error(`lib/player-page-words.ts has no words for the group ${key}`);
  const { stat, per_team_game: perGame } = groups[key].minimum;
  const { board } = GROUPS[key];
  // The page states the full list's minimum for both, so they have to be the same
  const listed = boardByKey(board).minimum;
  if (perGame && (listed?.stat !== stat || listed.per_team_game !== perGame)) {
    stop(FILE, `and players.json do not agree on the minimum for ${key}`);
  }
}
checkField("the league", league as unknown as PlayerPage["zones"]);

/** What only this player's page shows. A mistake in it stops the build at this page. */
export const pageOf = cache((player: Player) => checkPage(player, ownFile(player.id)));
