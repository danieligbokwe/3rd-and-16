import { existsSync } from "node:fs";
import path from "node:path";
import file from "@/content/photos.json";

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

type WithId = { id: string };

/** The picture is kept in public/players/ under the player's id, which never changes as names do. */
export const photoPath = ({ id }: WithId) => `/players/${id}.webp`;
/** The same picture, 360 by 300, for lists and cards. */
const smallPath = ({ id }: WithId) => `/players/small/${id}.webp`;

/** Most players have none, and their number takes its place. */
export const photoOf = ({ id }: WithId) => photos[id];

/** The address of a player's small photo, or null where there is none. */
export const faceOf = (player: WithId) => (photoOf(player) ? smallPath(player) : null);

for (const [id, photo] of Object.entries(photos)) {
  const missing = [photoPath({ id }), smallPath({ id })].find(
    (file) => !existsSync(path.join(process.cwd(), "public", file)),
  );
  if (missing) throw new Error(`content/photos.json has "${photo!.alt}", but no public${missing}`);
}
