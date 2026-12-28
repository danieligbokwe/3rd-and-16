import file from "@/content/nicknames.json";
import type { Player } from "./players";

type Nickname = {
  /** Whose it is, for whoever reads the list: it is looked up by the player's id. */
  player: string;
  nickname: string;
  /** A page that uses it: the player's own words, the team, the league or the press. */
  source: string;
};

const nicknames: Partial<Record<string, Nickname>> = file;

/** What fans and teammates call a player. Most players have none, and then nothing is shown (D-021). */
export const nicknameOf = ({ id }: Player) => nicknames[id]?.nickname;
