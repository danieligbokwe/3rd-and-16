import { PlayerLink } from "@/components/PlayerLink";
import { TeamLink } from "@/components/TeamLink";
import { teamByCode } from "@/lib/data";
import { positionWords } from "@/lib/player-words";
import { boards, players, type Player } from "@/lib/players";
import styles from "./Teammates.module.css";

/** Players who share a meeting room, whatever the exact name of their position. */
const ROOMS: Record<string, string> = {
  HB: "RB",
  FB: "RB",
  NT: "DT",
  DL: "DT",
  ILB: "LB",
  OLB: "LB",
  MLB: "LB",
  FS: "S",
  SS: "S",
  SAF: "S",
};
const room = ({ position }: Player) => ROOMS[position] ?? position;

const listed = new Set(boards.flatMap((board) => board.players));

/**
 * The others on the team who are on one of the full lists, those at the same position first. Everyone
 * who has played has a page (D-026), and a whole team would be a list of fifty.
 */
export function Teammates({ player }: { player: Player }) {
  const team = teamByCode(player.team);
  const others = players.filter(
    (one) => one !== player && one.team === player.team && listed.has(one),
  );
  const same = others.filter((one) => room(one) === room(player));
  const rest = others
    .filter((one) => !same.includes(one))
    .sort((a, b) => room(a).localeCompare(room(b)) || a.name.localeCompare(b.name));
  return (
    <>
      <ul className={styles.teammates}>
        {[...same, ...rest].map((one) => (
          <li key={one.id}>
            <PlayerLink player={one} colors={team.colors} />
            <span>{positionWords(one.position)}</span>
          </li>
        ))}
      </ul>
      <p className={styles.team}>
        The whole team: <TeamLink team={team} />
      </p>
    </>
  );
}
