"use client";

import { useSearchParams } from "next/navigation";
import { readView } from "./address";
import { GamesView } from "./GamesView";
import type { Schedule } from "./schedule";
import { useNow } from "./useNow";

type Props = Omit<Schedule, "now" | "isLive"> & {
  /** Stands in for the clock until the page has one. */
  writtenAt: number;
};

/** The games page by the visitor's own clock, showing the week or team in the address. */
export function LiveGames({ writtenAt, ...data }: Props) {
  const now = useNow();
  const view = readView(useSearchParams(), data.games, data.teams);
  return (
    <GamesView schedule={{ ...data, now: now ?? writtenAt, isLive: now !== null }} view={view} />
  );
}
