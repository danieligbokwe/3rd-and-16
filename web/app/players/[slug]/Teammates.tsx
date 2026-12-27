import { PlayerList } from "@/components/PlayerList";
import { TeamLink } from "@/components/TeamLink";
import { teamByCode } from "@/lib/data";
import { knownPlayers, type Player } from "@/lib/players";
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

/** The others on the team, those at the same position first. */
export function Teammates({ player }: { player: Player }) {
  const team = teamByCode(player.team);
  const others = knownPlayers(player.team).filter((one) => one !== player);
  const same = others.filter((one) => room(one) === room(player));
  const rest = others
    .filter((one) => !same.includes(one))
    .sort((a, b) => room(a).localeCompare(room(b)) || a.name.localeCompare(b.name));
  return (
    <>
      <div className={styles.teammates}>
        <PlayerList players={[...same, ...rest]} colors={team.colors} />
      </div>
      <p className={styles.team}>
        The whole team: <TeamLink team={team} />
      </p>
    </>
  );
}
