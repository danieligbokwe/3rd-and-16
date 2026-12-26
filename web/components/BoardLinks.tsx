import { BOARDS, boardPath, type BoardKey } from "@/lib/player-stats";
import { SectionLinks } from "./SectionLinks";

/** Links to the four full lists of players. */
export function BoardLinks({ current }: { current?: BoardKey }) {
  return (
    <SectionLinks
      label="Full lists"
      links={BOARDS.map(({ key, label }) => ({ href: boardPath(key), label }))}
      current={current && boardPath(current)}
    />
  );
}
