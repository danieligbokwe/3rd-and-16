import type { TeamIdentity } from "@/lib/data";
import { PageLink } from "./PageLink";
import styles from "./TeamCode.module.css";
import { teamPath } from "./TeamLink";

/** "CIN" beside a player's name, linked to the team's page and read out as the full name. */
export function TeamCode({ team }: { team: Pick<TeamIdentity, "team" | "slug" | "name"> }) {
  return (
    <PageLink className={styles.code} href={teamPath(team.slug)}>
      <span aria-hidden="true">{team.team}</span>
      <span className="sr-only">{team.name}</span>
    </PageLink>
  );
}
