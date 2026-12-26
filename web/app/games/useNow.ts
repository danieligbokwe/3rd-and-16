"use client";

import { useSyncExternalStore } from "react";

const SECOND = 1000;
const MINUTE = 60 * SECOND;

function everySecond(update: () => void) {
  const timer = setInterval(update, SECOND);
  return () => clearInterval(timer);
}

const thisMinute = () => Math.floor(Date.now() / MINUTE) * MINUTE;

/**
 * The current minute by the visitor's clock, or null while the page is being written to HTML.
 * It looks every second so the countdown turns over on time, and React redraws the page only when
 * the minute has changed.
 */
export function useNow(): number | null {
  return useSyncExternalStore(everySecond, thisMinute, () => null);
}
