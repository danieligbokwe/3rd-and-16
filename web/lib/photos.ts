import { existsSync } from "node:fs";
import path from "node:path";
import file from "@/content/photos.json";
import { players, type Player } from "./players";

/** A free photo of a player, never shown without its credit (D-020). */
export type Photo = {
  /** Who took it and when: "All-Pro Reels, 2026". */
  by: string;
  /** Where it was published. */
  page: string;
  /** "CC BY-SA 4.0", and where to read what that allows. */
  license: string;
  licensePage: string;
  alt: string;
};

const photos: Partial<Record<string, Photo>> = file;

/** The picture is kept in public/players/ under the player's id, which never changes as names do. */
export const photoPath = ({ id }: Player) => `/players/${id}.webp`;

/** Most players have none, and their number takes its place. */
export const photoOf = ({ id }: Player) => photos[id];

const missing = players.find(
  (player) => photoOf(player) && !existsSync(path.join(process.cwd(), "public", photoPath(player))),
);
if (missing) throw new Error(`content/photos.json lists ${missing.name}, but there is no picture`);
