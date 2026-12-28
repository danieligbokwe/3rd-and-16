"use client";

import type { View } from "./address";
import { LatestResults } from "./LatestResults";
import { NextUp } from "./NextUp";
import { weeksOf, type Schedule } from "./schedule";
import { TeamSchedule } from "./TeamSchedule";
import { ViewPicker } from "./ViewPicker";
import { Week } from "./Week";
import { weekName } from "./words";

/** The menu of views, then the one that was picked. */
export function GamesView({ schedule, view }: { schedule: Schedule; view: View }) {
  return (
    <>
      <ViewPicker schedule={schedule} view={view} />
      <p className="sr-only" aria-live="polite">
        Showing {describe(view, schedule)}
      </p>
      {view.name === "next" && <NextUp schedule={schedule} />}
      {view.name === "results" && <LatestResults schedule={schedule} />}
      {view.name === "week" && <Week key={view.week} schedule={schedule} week={view.week} />}
      {view.name === "team" && <TeamSchedule schedule={schedule} code={view.team} />}
    </>
  );
}

/** Read out when the view changes, for visitors who cannot see that it did. */
function describe(view: View, { games, teams }: Schedule): string {
  if (view.name === "team") return `every ${teams[view.team].nickname} game`;
  if (view.name === "week") return weekName(weeksOf(games).find(({ week }) => week === view.week)!);
  return view.name === "results" ? "the latest results" : "what is next";
}
