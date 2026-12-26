import { PageLink } from "./PageLink";
import styles from "./SectionLinks.module.css";

type Props = {
  /** What the links lead to, for screen readers. */
  label: string;
  links: { href: string; label: string }[];
  /** The address of the page this is on. */
  current?: string;
};

/** A row of links between pages of the same kind, with the open one underlined in yellow. */
export function SectionLinks({ label, links, current }: Props) {
  return (
    <nav className={styles.links} aria-label={label}>
      {links.map((link) => (
        <PageLink
          key={link.href}
          href={link.href}
          aria-current={link.href === current ? "page" : undefined}
        >
          {link.label}
        </PageLink>
      ))}
    </nav>
  );
}
