import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { BoardLinks } from "@/components/BoardLinks";
import { PlayerCard } from "@/components/PlayerCard";
import { TeamLink } from "@/components/TeamLink";
import { teamBlock } from "@/lib/colors";
import { teams } from "@/lib/data";
import { pageMetadata } from "@/lib/metadata";
import { photoOf } from "@/lib/photos";
import { splitName } from "@/lib/player-stats";
import { photographed, type Player } from "@/lib/players";
import styles from "./page.module.css";

export const metadata: Metadata = pageMetadata(
  `Photos of ${photographed.length} NFL players`,
  `${photographed.length} players in their team’s colors, with the photographer and license of every photo.`,
);

const byLastName = (a: Player, b: Player) =>
  splitName(a.name).last.localeCompare(splitName(b.name).last);

/** Teams from A to Z by the letters on their buttons, and the players of each by last name. */
const groups = teams
  .map((team) => ({
    team,
    players: photographed.filter((player) => player.team === team.team).sort(byLastName),
  }))
  .filter(({ players }) => players.length)
  .sort((a, b) => a.team.team.localeCompare(b.team.team));

/**
 * How wide and how high a team's block of cards is. Six photos are three wide and two high, not five
 * with one left over, and small teams fill the space beside them.
 */
function block(photos: number, most: number): [number, number] {
  const left = (columns: number) => Math.ceil(photos / columns) * columns - photos;
  const [columns] =
    photos <= most
      ? [photos]
      : [most, most - 1, most - 2].filter((one) => one > 1).sort((a, b) => left(a) - left(b));
  return [columns, Math.ceil(photos / columns)];
}

/** A team's block on a phone, a tablet and a wide screen. */
function shape(photos: number) {
  const [narrow] = block(photos, 2);
  const [middle, middleRows] = block(photos, 3);
  const [wide, wideRows] = block(photos, 5);
  return {
    "--narrow": narrow,
    "--middle": middle,
    "--middle-rows": middleRows,
    "--wide": wide,
    "--wide-rows": wideRows,
  } as CSSProperties;
}

/** Every photo on the site, which is also where the small ones on other pages have their credit (D-025). */
export default function Photos() {
  return (
    <div className="wrap">
      <BoardLinks current="photos" />

      <section className="opening">
        <h1>All {photographed.length} player photos</h1>
        <p className="lede">
          Each is free to use under the license named below it. We crop them and change nothing else.
        </p>
      </section>

      <nav className={styles.index} aria-label="Teams">
        {groups.map(({ team }) => (
          <a
            key={team.team}
            className="lit"
            href={`#${team.slug}`}
            title={team.nickname}
            style={teamBlock(team.colors)}
          >
            <span aria-hidden="true">{team.team}</span>
            <span className="sr-only">{team.name}</span>
          </a>
        ))}
      </nav>

      <div className={styles.wall}>
        {groups.map(({ team, players }) => (
          <section
            key={team.team}
            id={team.slug}
            className={styles.team}
            style={shape(players.length)}
          >
            <h2>
              <TeamLink team={team} />
            </h2>
            {players.map((player) => {
              const { alt, by, page, license, licensePage } = photoOf(player)!;
              return (
                <PlayerCard key={player.id} player={player} colors={team.colors} alt={alt}>
                  <p className={styles.credit}>
                    <a href={page}>{by}</a> <a href={licensePage}>{license}</a>
                  </p>
                </PlayerCard>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}
