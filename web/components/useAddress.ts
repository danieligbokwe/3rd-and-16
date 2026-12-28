"use client";

import { useSyncExternalStore } from "react";
import type { Direction } from "@/lib/units";

// What a visitor picks is kept in the address, as in ?team=CIN&sort=run_block, so a view can be
// shared and the back button returns to it. Next's useSearchParams would leave the tables out of
// the static HTML, so this file reads the address directly.

// replaceState changes the address without telling anyone, and popstate only covers the back
// button. This event tells the page to read the address again after we change it.
const CHANGED = "addresschange";

function subscribe(update: () => void) {
  window.addEventListener("popstate", update);
  window.addEventListener(CHANGED, update);
  return () => {
    window.removeEventListener("popstate", update);
    window.removeEventListener(CHANGED, update);
  };
}

/** One value from the address, or "" when it is not there. */
function useParam(name: string): string {
  const read = () => new URLSearchParams(window.location.search).get(name) ?? "";
  return useSyncExternalStore(subscribe, read, () => "");
}

/** Change values in the address without loading the page again. An empty one is taken out. */
function setParams(values: Record<string, string>) {
  const url = new URL(window.location.href);
  for (const [name, value] of Object.entries(values)) {
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
  }
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event(CHANGED));
}

/** The code of the team a visitor picked, or "" for all teams. */
export function useTeamParam() {
  const team = useParam("team").toUpperCase();
  return [team, (code: string) => setParams({ team: code })] as const;
}

type Sortable = { key: string; bestFirst: Direction };

/**
 * How a table is sorted. It opens with the best of the `start` column on top. Picking a column
 * puts its best first, and picking it again turns the order around.
 */
export function useSortParam(columns: Sortable[], start: string) {
  const asked = useParam("sort");
  const isReversed = useParam("order") === "reversed";
  const find = (key: string) => columns.find((column) => column.key === key);
  const { key: sortKey, bestFirst } = find(asked) ?? find(start)!;
  const worstFirst: Direction = bestFirst === "ascending" ? "descending" : "ascending";

  function sortBy(key: string) {
    setParams({
      sort: key === start ? "" : key,
      order: key === sortKey && !isReversed ? "reversed" : "",
    });
  }

  return { sortKey, direction: isReversed ? worstFirst : bestFirst, sortBy };
}

/** What a visitor picked out of `choices`. The first is what the page opens with. */
export function useChoiceParam(name: string, choices: string[]) {
  const asked = useParam(name);
  const choice = choices.includes(asked) ? asked : choices[0];
  return [choice, (key: string) => setParams({ [name]: key === choices[0] ? "" : key })] as const;
}
