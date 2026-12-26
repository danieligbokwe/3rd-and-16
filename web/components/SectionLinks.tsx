import { PageLink } from "./PageLink";
import styles from "./SectionLinks.module.css";

type Props = {
  /** What the links lead to, for screen readers. */
  label: string;
  links: { href: string; label: string }[];
  /** The address of the page this is on. */
  current?: string;
};

/**
 * A row of links between pages of the same kind, with the open one underlined in yellow, or
 * between the parts of one page.
 */
export function SectionLinks({ label, links, current }: Props) {
  return (
    <nav className={styles.links} aria-label={label}>
      {links.map(({ href, label: words }) =>
        href.startsWith("#") ? (
          <a key={href} href={href} aria-current={href === current ? "location" : undefined}>
            {words}
          </a>
        ) : (
          <PageLink key={href} href={href} aria-current={href === current ? "page" : undefined}>
            {words}
          </PageLink>
        ),
      )}
    </nav>
  );
}
