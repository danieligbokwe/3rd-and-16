"use client";

import { useSyncExternalStore } from "react";

// replaceState changes the address without telling anyone, and popstate only covers the back
// button. This event tells the page to read the address again after we change it.
const CHANGED = "teamparamchange";

function subscribe(update: () => void) {
  window.addEventListener("popstate", update);
  window.addEventListener(CHANGED, update);
  return () => {
    window.removeEventListener("popstate", update);
    window.removeEventListener(CHANGED, update);
  };
}

function readTeam() {
  return new URLSearchParams(window.location.search).get("team")?.toUpperCase() ?? "";
}

function writeTeam(team: string) {
  const url = new URL(window.location.href);
  if (team) url.searchParams.set("team", team);
  else url.searchParams.delete("team");
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event(CHANGED));
}

/**
 * The chosen team, kept in the address as ?team=XXX so it can be shared.
 * Next's useSearchParams would leave the table out of the static HTML, so this reads it directly.
 */
export function useTeamParam() {
  const team = useSyncExternalStore(subscribe, readTeam, () => "");
  return [team, writeTeam] as const;
}
