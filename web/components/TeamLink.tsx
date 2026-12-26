import { sideBySide } from "@/lib/colors";
import type { TeamIdentity } from "@/lib/data";
import { PageLink } from "./PageLink";
import styles from "./TeamLink.module.css";

/** A team's main colors side by side. Appears wherever a team does. */
function HelmetStripe({ colors }: Pick<TeamIdentity, "colors">) {
  return <span className={styles.stripe} style={{ background: sideBySide(colors) }} />;
}

export const teamPath = (slug: string) => `/teams/${slug}/`;

type Props = {
  team: TeamIdentity;
  /** "responsive" shows the full name where there is room for it. */
  name?: "nickname" | "responsive";
};

/** A team's name and colors, linked to its page (D-012). */
export function TeamLink({ team, name = "nickname" }: Props) {
  return (
    <PageLink href={teamPath(team.slug)} className={styles.link}>
      <HelmetStripe colors={team.colors} />
      {name === "responsive" ? (
        <>
          <span className={styles.wide}>{team.name}</span>
          <span className={styles.narrow}>{team.nickname}</span>
        </>
      ) : (
        <span>{team.nickname}</span>
      )}
    </PageLink>
  );
}
