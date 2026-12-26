"use client";

import { useEffect, useRef, useState } from "react";
import { SectionLinks } from "@/components/SectionLinks";
import styles from "./page.module.css";

type Props = { links: { href: string; label: string }[] };

/** Links to the parts of the page, which stay on screen and mark the part being read. */
export function JumpLinks({ links }: Props) {
  const bar = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState("");

  useEffect(() => {
    // A part is being read once it reaches the upper part of the screen, just under this bar
    const watcher = new IntersectionObserver(
      (parts) => {
        const reached = parts.find((part) => part.isIntersecting);
        if (reached) setCurrent(`#${reached.target.id}`);
      },
      { rootMargin: "-90px 0px -75% 0px" },
    );
    links.forEach(({ href }) => watcher.observe(document.querySelector(href)!));
    return () => watcher.disconnect();
  }, [links]);

  useEffect(() => {
    // On a phone the row is wider than the screen, so it slides along with the reader
    const nav = bar.current!.querySelector("nav")!;
    const link = nav.querySelector<HTMLElement>("[aria-current]");
    if (link) nav.scrollTo({ left: link.offsetLeft - nav.offsetLeft - nav.clientWidth / 3 });
  }, [current]);

  return (
    <div className={styles.jump} ref={bar}>
      <SectionLinks label="On this page" links={links} current={current} />
    </div>
  );
}
