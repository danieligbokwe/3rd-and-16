"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./page.module.css";

type Props = { links: { href: string; label: string }[] };

/** A glass bar of links to the parts of the page. It stays in reach and marks the part being read. */
export function JumpLinks({ links }: Props) {
  const bar = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState("");

  useEffect(() => {
    // A part is being read once it reaches the upper part of the screen, just under this bar
    const watcher = new IntersectionObserver(
      (parts) => {
        const reached = parts.find((part) => part.isIntersecting);
        if (reached) setCurrent(`#${reached.target.id}`);
      },
      { rootMargin: "-160px 0px -60% 0px" },
    );
    links.forEach(({ href }) => watcher.observe(document.querySelector(href)!));
    return () => watcher.disconnect();
  }, [links]);

  useEffect(() => {
    // On a phone the row is wider than the screen, so it slides along with the reader
    const link = bar.current!.querySelector<HTMLElement>("[aria-current]");
    if (link) bar.current!.scrollTo({ left: link.offsetLeft - bar.current!.clientWidth / 3 });
  }, [current]);

  return (
    <nav className={styles.parts} aria-label="On this page" ref={bar}>
      {links.map(({ href, label }) => (
        <a key={href} href={href} aria-current={href === current ? "location" : undefined}>
          {label}
        </a>
      ))}
    </nav>
  );
}
