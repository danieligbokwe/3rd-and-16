import { PageLink } from "@/components/PageLink";
import { BandHeading, PlayerBand } from "@/components/PlayerBand";
import { season, smallSample, throughWeek } from "@/lib/data";
import {
  BOARDS,
  boardPath,
  PLAYER_STATS,
  playerPath,
  splitName,
  wholeNumber,
} from "@/lib/player-stats";
import { amount, lead } from "@/lib/player-words";
import { boardByKey, leaderLists, type LeaderList } from "@/lib/players";
import styles from "./page.module.css";

/** How far ahead of second place a list's leader is, as a share of second place. */
function leadShare(list: LeaderList): number {
  const second = list.leaders[1];
  return second?.value > 0 ? lead(list) / second.value : 0;
}

/** Of the leaders in passing, rushing and receiving yards, the one furthest ahead. */
export const standout: LeaderList = leaderLists
  .filter(({ stat }) => stat === "yards")
  .sort((a, b) => leadShare(b) - leadShare(a))[0];

const [first, second] = standout.leaders;
const yards = PLAYER_STATS[standout.board].yards.name;

/** Finishes a sentence that starts with the leader's name. "251 receiving yards" gains a "more". */
export const finding =
  lead(standout) > 0
    ? `has ${amount(lead(standout), yards).replace(" ", " more ")} than anyone else`
    : `is level with ${second.player.name} on ${amount(first.value, yards)}`;

/** The top of the front page: the player who stands out most, in team colors. */
export function Standout() {
  const { player, value } = first;
  const people = BOARDS.find(({ key }) => key === standout.board)!.people;
  return (
    <PlayerBand player={player}>
      <p className={styles.when}>
        {season} · Through week {throughWeek}
      </p>
      <BandHeading name={player.name}>{finding}</BandHeading>
      {lead(standout) > 0 && (
        <p className={styles.story}>
          That is {wholeNumber(value)} so far. {second.player.name} is next with{" "}
          {wholeNumber(second.value)}.
        </p>
      )}
      {smallSample && <p className="early">{smallSample}</p>}
      <p className={styles.storyLinks}>
        <PageLink href={playerPath(player.slug)}>Every {splitName(player.name).last} game</PageLink>
        <PageLink href={boardPath(standout.board)}>
          All {wholeNumber(boardByKey(standout.board).players.length)} {people}
        </PageLink>
      </p>
    </PlayerBand>
  );
}
