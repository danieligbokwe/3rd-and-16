import { PlayerCard } from "@/components/PlayerCard";
import { PlayerList } from "@/components/PlayerList";
import { throughWeek, type Team } from "@/lib/data";
import { rankedIn } from "@/lib/player-stats";
import { bestRank, positionWords } from "@/lib/player-words";
import { knownPlayers, type Player } from "@/lib/players";
import { ordinal } from "@/lib/words";
import styles from "./TopPlayers.module.css";

/** A full row of cards on a wide screen. */
const TO_KNOW = 6;

/** A team's players by the best place in the league they have in anything. */
function rankedPlayers({ team }: Team): Player[] {
  return knownPlayers(team)
    .map((player) => ({ player, ...bestRank(player) }))
    .sort((a, b) => a.rank - b.rank || b.best.length - a.best.length)
    .map(({ player }) => player);
}

/** The best of the team as photo cards, each with what the player ranks best in. */
export function TopPlayers({ team }: { team: Team }) {
  const { nickname, colors } = team;
  return (
    <section className={styles.section} aria-labelledby="players-title">
      <h2 id="players-title">The {nickname} to know</h2>
      <p className={styles.note}>
        Each with their best place in the league, through week {throughWeek}.
      </p>
      <ul className={styles.cards}>
        {rankedPlayers(team)
          .slice(0, TO_KNOW)
          .map((player) => {
            const { rank, best } = bestRank(player);
            return (
              <li key={player.id}>
                <PlayerCard player={player} colors={colors}>
                  <p className={styles.position}>{positionWords(player.position)}</p>
                  {best.length > 0 && (
                    <p>
                      <strong>{ordinal(rank)}</strong> in {rankedIn(best[0].board, best[0].stat)}
                    </p>
                  )}
                </PlayerCard>
              </li>
            );
          })}
      </ul>
    </section>
  );
}

/** The others, with their positions. Nothing where there are none. */
export function MorePlayers({ team }: { team: Team }) {
  const others = rankedPlayers(team).slice(TO_KNOW);
  if (!others.length) return null;
  return (
    <section className={styles.section} aria-labelledby="more-title">
      <h2 id="more-title">More {team.nickname}</h2>
      <PlayerList players={others} colors={team.colors} />
    </section>
  );
}
