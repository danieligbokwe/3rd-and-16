"use client";

import { useSyncExternalStore } from "react";

// These match the breakpoints in ranking.module.css
const PHONE = "(width < 760px)";
const TABLET = "(width < 1080px)";

function subscribe(update: () => void) {
  const queries = [PHONE, TABLET].map((query) => window.matchMedia(query));
  queries.forEach((query) => query.addEventListener("change", update));
  return () => queries.forEach((query) => query.removeEventListener("change", update));
}

function countColumns() {
  if (window.matchMedia(PHONE).matches) return 4;
  return window.matchMedia(TABLET).matches ? 8 : 9;
}

/**
 * How many ranking columns are showing. The details row must span exactly this many:
 * spanning hidden ones makes the browser add empty columns and squeeze the real ones.
 */
export function useVisibleColumns() {
  return useSyncExternalStore(subscribe, countColumns, () => 9);
}
