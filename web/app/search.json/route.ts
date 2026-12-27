import { identity, teams, throughWeek } from "@/lib/data";
import { nicknameOf } from "@/lib/nicknames";
import { pageOf } from "@/lib/player-pages";
import { PLAYER_STATS } from "@/lib/player-stats";
import { amount, positionWords } from "@/lib/player-words";
import { players, weekBest, type Player } from "@/lib/players";
import { pack, unpack, type SearchFile } from "@/lib/search";

// One small file with every player and team, written when the site is built (D-027). The search
// loads it once a visitor reaches for it, so no page gets heavier.
export const dynamic = "force-static";

/** What fans also type for a team, beside its name and its code. */
const ALSO_CALLED: Record<string, string[]> = {
  ARI: ["Cards"],
  JAX: ["Jags", "JAC"],
  LA: ["LAR"],
  LAC: ["LA"],
  MIN: ["Vikes"],
  NE: ["Pats"],
  NYG: ["NY"],
  NYJ: ["NY"],
  PHI: ["Philly"],
  SF: ["Niners"],
  TB: ["Bucs"],
  WAS: ["WSH"],
};

const HIGH_PLACE = 40;

/**
 * How well known a player is. It is shown nowhere and only puts equal matches in order: "jackson"
 * should start with Lamar Jackson even in a season cut short. So it adds up this season and the
 * career: each number that is among the league's top 40, and one more for every 2,500 yards, or for
 * every 12 sacks and interceptions, so far. Games settle a tie.
 */
function knownFor(player: Player) {
  const highPlaces = Object.values(player.boards)
    .flatMap(({ stats }) => Object.values(stats))
    .filter(({ rank }) => rank !== null && rank <= HIGH_PLACE).length;
  const { games, passing, rushing, receiving, defense } = pageOf(player).career.total;
  const yards = (passing?.yards ?? 0) + (rushing?.yards ?? 0) + (receiving?.yards ?? 0);
  const takenAway = (defense?.sacks ?? 0) + (defense?.interceptions ?? 0);
  return { fame: highPlaces + yards / 2500 + takenAway / 12, games };
}

/** The file leaves out addresses. A wrong one would lead nowhere, so this checks them all. */
function packed(player: Player) {
  // Named one by one: a copy of the whole player would read every game from the player's own file
  const { slug, name, position, team, number } = player;
  const row = pack({ slug, name, position, team, number, nickname: nicknameOf(player) });
  if (unpack(row).slug !== slug) {
    throw new Error(`lib/search.ts does not find the page of ${name} again`);
  }
  return row;
}

/** Every career is a file of its own. Each is read once, and only two numbers of it are kept. */
function byFame(): Player[] {
  return players
    .map((player) => ({ player, ...knownFor(player) }))
    .sort((a, b) => b.fame - a.fame || b.games - a.games)
    .map(({ player }) => player);
}

// All of it happens in here, because a build loads this file more often than it asks for the answer
export function GET() {
  const bestKnown = byFame();
  const file: SearchFile = {
    throughWeek,
    positions: Object.fromEntries(
      players.map(({ position }) => [position, positionWords(position)] as const),
    ),
    teams: teams.map((team) => ({
      ...identity(team),
      division: team.division,
      also: ALSO_CALLED[team.team] ?? [],
    })),
    players: bestKnown.map(packed),
    best: weekBest.flatMap(({ board, stat, games }) =>
      games
        .slice(0, 1)
        .map(({ player, value }): [number, string] => [
          bestKnown.indexOf(player),
          amount(value, PLAYER_STATS[board][stat].name),
        ]),
    ),
  };
  return Response.json(file);
}
