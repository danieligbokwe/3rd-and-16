"use client";

import { useSyncExternalStore } from "react";

// These match the breakpoints in ranking.module.css and PlayerTable.module.css
const PHONE = "(width < 760px)";
const TABLET = "(width < 1080px)";

export type Screen = "phone" | "tablet" | "desktop";

function subscribe(update: () => void) {
  const queries = [PHONE, TABLET].map((query) => window.matchMedia(query));
  queries.forEach((query) => query.addEventListener("change", update));
  return () => queries.forEach((query) => query.removeEventListener("change", update));
}

function read(): Screen {
  if (window.matchMedia(PHONE).matches) return "phone";
  return window.matchMedia(TABLET).matches ? "tablet" : "desktop";
}

/** Which of the three table layouts is showing. */
export function useScreen(): Screen {
  return useSyncExternalStore(subscribe, read, () => "desktop");
}
