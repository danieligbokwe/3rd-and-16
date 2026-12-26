import Link from "next/link";
import type { ComponentProps } from "react";

/**
 * A link to another page of this site.
 *
 * Pages load when a visitor clicks, not before. A page here can link to all 32 teams, and loading
 * them early would waste a phone's data. Early loading also asks for files that a build made on
 * Windows saves under the wrong names, which fills the browser console with errors.
 */
export function PageLink(props: Omit<ComponentProps<typeof Link>, "prefetch">) {
  return <Link {...props} prefetch={false} />;
}
