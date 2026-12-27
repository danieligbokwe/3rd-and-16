import type { Metadata } from "next";
import { BoardLinks } from "@/components/BoardLinks";
import { DefinitionLinks, Definitions, type Definition } from "@/components/Definitions";
import { PlayerTable, type PlayerRow } from "@/components/PlayerTable";
import { identity, season, smallSample, teams, throughWeek } from "@/lib/data";
import { pageMetadata } from "@/lib/metadata";
import {
  BOARDS,
  hasNone,
  PLAYER_STATS,
  statId,
  type BoardKey,
} from "@/lib/player-stats";
import { leadSentence, listHeadline, minimumWords, rankedWithMinimum } from "@/lib/player-words";
import { boardByKey, leadersOf, type Player } from "@/lib/players";

const wordsFor = (board: BoardKey) => BOARDS.find(({ key }) => key === board)!;

export function boardMetadata(board: BoardKey): Metadata {
  const { label, people } = wordsFor(board);
  return pageMetadata(
    `${label} leaders, ${season} week ${throughWeek}`,
    `${listHeadline(leadersOf(board)[0])}. All ${boardByKey(board).players.length} ${people} ranked.`,
  );
}

/** Only what the table needs, so the page stays small. */
function toRow(board: BoardKey, player: Player): PlayerRow {
  const { slug, name, number, position, team, boards } = player;
  const stats = Object.entries(boards[board]!.stats).map(([key, { value, rank }]) => [
    key,
    { value, rank: hasNone(board, key, value) ? null : rank },
  ]);
  return { slug, name, number, position, team, stats: Object.fromEntries(stats) };
}

/** A full list of players at one part of the game. */
export function BoardPage({ board }: { board: BoardKey }) {
  const { label, person } = wordsFor(board);
  const { stats, players, minimum } = boardByKey(board);
  const [mainList, ...otherLists] = leadersOf(board);
  const definitions: Definition[] = stats.map((stat) => ({
    id: statId(board, stat),
    term: PLAYER_STATS[board][stat].label,
    meaning: PLAYER_STATS[board][stat].meaning,
  }));
  const listed = minimum
    ? `At least ${minimumWords(board, minimum)} to be listed, the league’s own minimum: ${minimum.per_team_game} for each game the team has played.`
    : "Listed: everyone in the league’s top 25 in at least one of these numbers.";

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
        rows={players.map((player) => toRow(board, player))}
        teams={teams.map(identity)}
        caption={`${season} regular season, through week ${throughWeek}. ${listed}`}
        minimum={
          minimum
            ? `The minimum is ${minimumWords(board, minimum)}.`
            : `It takes a place in the league’s top 25.`
        }
      >
        <DefinitionLinks items={definitions} />
      </PlayerTable>

      <Definitions
        items={definitions}
        closing={
          minimum
            ? `Totals are ranked among every player in the league, so a rank can be skipped here when a ${person} without enough ${PLAYER_STATS[board][minimum.stat].label.toLowerCase()} holds it. ${rankedWithMinimum(board)} are ranked only among the players listed. Players who are level share a rank.`
            : `${label} ranks count every defender in the league, so some are skipped here. Players who are level share a rank.`
        }
      />
    </div>
  );
}
