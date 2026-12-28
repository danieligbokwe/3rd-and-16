import { BOARDS, boardPath, type BoardKey } from "@/lib/player-stats";
import { photographed } from "@/lib/players";
import styles from "./BoardLinks.module.css";
import { PageLink } from "./PageLink";
import { SectionLinks } from "./SectionLinks";

type Props = {
  /** Which of these pages this is. */
  current?: BoardKey | "photos";
};

/** Links to the four full lists of players, and to the page with every photo. */
export function BoardLinks({ current }: Props) {
  const isPhotos = current === "photos";
  return (
    <div className={styles.row}>
      <SectionLinks
        label="Full lists"
        links={BOARDS.map(({ key, label }) => ({ href: boardPath(key), label }))}
        current={current && !isPhotos ? boardPath(current) : undefined}
      />
      {!isPhotos && (
        <PageLink href="/players/photos/">All {photographed.length} player photos</PageLink>
      )}
    </div>
  );
}
