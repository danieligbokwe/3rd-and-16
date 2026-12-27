import type { Metadata } from "next";
import { BoardLinks } from "@/components/BoardLinks";
import { DefinitionLinks, Definitions, type Definition } from "@/components/Definitions";
import { PlayerTable } from "@/components/PlayerTable";
import type { PlayerRow } from "@/components/PlayerTableRow";
import { identity, season, smallSample, teams, throughWeek } from "@/lib/data";
import { pageMetadata } from "@/lib/metadata";
import {
  BOARDS,
  hasNone,
  PLAYER_STATS,
  statId,
  wholeNumber,
  type BoardKey,
} from "@/lib/player-stats";
import { leadSentence, listHeadline, minimumWords, rankedWithMinimum } from "@/lib/player-words";
import { boardByKey, leadersOf, type Board, type Player } from "@/lib/players";

const wordsFor = (board: BoardKey) => BOARDS.find(({ key }) => key === board)!;

export function boardMetadata(board: BoardKey): Metadata {
  const { label, people } = wordsFor(board);
  const { players, ranked } = boardByKey(board);
  return pageMetadata(
    `${label} leaders, ${season} week ${throughWeek}`,
    `${listHeadline(leadersOf(board)[0])}. All ${wholeNumber(players.length)} ${people}, ${ranked.length} of them ranked.`,
  );
}

/** Only what the table needs, so the page stays small. */
function toRow({ key, stats, ranked }: Board, player: Player): PlayerRow {
  const { slug, name, number, position, team, boards } = player;
  const numbers = stats.map((stat) => ({ stat, ...boards[key]!.stats[stat] }));
  const row = { slug, name, number, position, team, values: numbers.map(({ value }) => value) };
  if (!ranked.includes(player)) return row;
  return {
    ...row,
    ranks: numbers.map(({ stat, value, rank }) => (hasNone(key, stat, value) ? null : rank)),
  };
}

/** A full list of players at one part of the game (D-026). */
export function BoardPage({ board }: { board: BoardKey }) {
  const { person } = wordsFor(board);
  const list = boardByKey(board);
  const { stats, players, minimum } = list;
  const [mainList, ...otherLists] = leadersOf(board);
  const definitions: Definition[] = stats.map((stat) => ({
    id: statId(board, stat),
    term: PLAYER_STATS[board][stat].label,
    meaning: PLAYER_STATS[board][stat].meaning,
  }));
  const rule = minimum
    ? {
        minimum: `at least ${minimumWords(board, minimum)}`,
        reason: `, the league’s own minimum of ${minimum.per_team_game} per team game`,
        tooFew: `Fewer than ${minimumWords(board, minimum)}, too few to be ranked`,
      }
    : { minimum: "a place in the league’s top 25 in at least one of these numbers" };

  return (
    <div className="wrap">
      <BoardLinks current={board} />

      <section className="opening">
        <p className="when">
          {season} · Through week {throughWeek}
        </p>
        <h1>{listHeadline(mainList)}</h1>
        <p className="lede">
          {otherLists.map((list) => leadSentence(list, mainList.leaders[0].player)).join(" ")} This is the season so far, not a forecast.
        </p>
        {smallSample && <p className="early">{smallSample}</p>}
      </section>

      <PlayerTable
        board={board}
        stats={stats}
        rows={players.map((player) => toRow(list, player))}
        teams={teams.map(identity)}
        when={`${season} regular season, through week ${throughWeek}.`}
        {...rule}
      >
        <DefinitionLinks items={definitions} />
      </PlayerTable>

      <Definitions
        items={definitions}
        closing={
          minimum
            ? `Totals are ranked among every player in the league, so a rank is skipped where a ${person} with too few ${PLAYER_STATS[board][minimum.stat].label.toLowerCase()} holds it. ${rankedWithMinimum(board)} are ranked only among players with enough. Players who are level share a rank.`
            : `Ranks count every ${person} in the league, so one is skipped where a ${person} with a dash holds it. Players who are level share a rank.`
        }
      />
    </div>
  );
}
