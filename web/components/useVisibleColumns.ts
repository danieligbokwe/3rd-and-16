"use client";

import { useSyncExternalStore } from "react";

// These match the breakpoints in ranking.module.css
const PHONE = "(width < 760px)";
const TABLET = "(width < 1080px)";

/** Every screen shows four: rank, team, one number and the details button. */
const ALWAYS = 4;

function subscribe(update: () => void) {
  const queries = [PHONE, TABLET].map((query) => window.matchMedia(query));
  queries.forEach((query) => query.addEventListener("change", update));
  return () => queries.forEach((query) => query.removeEventListener("change", update));
}

/**
 * How many ranking columns are showing. The details row must span exactly this many:
 * spanning hidden ones makes the browser add empty columns and squeeze the real ones.
 *
 * A tablet adds the ranking's own columns (`extras`), and a desktop adds the weekly trend, if there
 * is one yet. For the offensive line, with four extras, that makes 4 on a phone, 8 on a tablet and
 * 9 on a desktop.
 */
export function useVisibleColumns(extras: number, hasTrend: boolean) {
  const onDesktop = ALWAYS + extras + (hasTrend ? 1 : 0);
  return useSyncExternalStore(
    subscribe,
    () => {
      if (window.matchMedia(PHONE).matches) return ALWAYS;
      return window.matchMedia(TABLET).matches ? ALWAYS + extras : onDesktop;
    },
    () => onDesktop,
  );
}
