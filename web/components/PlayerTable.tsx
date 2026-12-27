"use client";

import { Fragment, useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import type { TeamIdentity } from "@/lib/data";
import { inOrder } from "@/lib/player-order";
import {
  bestFirst,
  BOARDS,
  PLAYER_STATS,
  rankedIn,
  ranksEveryone,
  wholeNumber,
  type BoardKey,
} from "@/lib/player-stats";
import type { Direction } from "@/lib/units";
import { ordinal } from "@/lib/words";
import { Choices } from "./Choices";
import { PageLink } from "./PageLink";
import styles from "./PlayerTable.module.css";
import { mainClass, PlayerTableRow, statClass, TABLET_STATS, type PlayerRow } from "./PlayerTableRow";
import shared from "./ranking.module.css";
import { statScale, StatScaleLabels } from "./StatBar";
import { teamPath } from "./TeamLink";
import { useChoiceParam, useSortParam, useTeamParam } from "./useAddress";
import { useLongList } from "./useLongList";
import { useScreen } from "./useScreen";

/** Rank, player, one number and the details button are on every screen. */
const ALWAYS = 4;
/** With more stats than this, a wide screen has less room for names and bars. */
const ROOMY_STATS = 8;

/** Who is on the list. It opens with the first. */
const VIEWS = ["everyone", "ranked"];

/** Names run from A to Z, and stats start with the best. */
const firstOrder = (board: BoardKey, key: string): Direction =>
  key === "name" ? "ascending" : bestFirst(board, key);

type Props = {
  board: BoardKey;
  /** Keys in column order. The first is the main one, which gets the bars. */
  stats: string[];
  rows: PlayerRow[];
  teams: TeamIdentity[];
  /** Season and week. */
  when: string;
  /** What it takes to be ranked, "at least 196 throws", and the rest of that sentence. */
  minimum: string;
  reason?: string;
  /** Where the players without a rank start in an average: "Fewer than 196 throws". */
  tooFew?: string;
  /** Shown just above the table. */
  children?: ReactNode;
};

/** Everyone at one part of the game, or only those with enough plays to be ranked. */
export function PlayerTable(props: Props) {
  const { board, stats, rows, teams, when, minimum, reason, tooFew, children } = props;
  const { label, people, person, everyone } = BOARDS.find(({ key }) => key === board)!;
  const [main, ...others] = stats;
  const words = PLAYER_STATS[board];
  const screen = useScreen();
  const [view, setView] = useChoiceParam("show", VIEWS);
  const [param, setTeam] = useTeamParam();
  const team = teams.find((one) => one.team === param);
  const columns = ["name", ...stats].map((key) => ({ key, bestFirst: firstOrder(board, key) }));
  const { sortKey, direction, sortBy } = useSortParam(columns, main);
  // The bars grow out from zero once, on load, and not again after a sort
  const [intro, setIntro] = useState(true);
  const [open, setOpen] = useState<string[]>([]);
  const body = useRef<HTMLTableSectionElement>(null);

  const scale = useMemo(() => statScale(rows.map(({ values }) => values[0] ?? 0)), [rows]);
  const ranked = useMemo(() => rows.filter(({ ranks }) => ranks), [rows]);
  const sorted = stats.indexOf(sortKey);
  // One lucky throw must not lead the league in an average
  const rankedFirst = sorted >= 0 && !ranksEveryone(board, sortKey);
  const list = useMemo(() => {
    const order = {
      by: sorted < 0 ? ("name" as const) : sorted,
      direction,
      best: stats.map((key) => bestFirst(board, key)),
      rankedFirst,
    };
    const chosen = view === "ranked" ? ranked : rows;
    return inOrder(team ? chosen.filter((row) => row.team === team.team) : chosen, order);
  }, [board, direction, ranked, rankedFirst, rows, sorted, stats, team, view]);

  const { shown, hasMore, showAll } = useLongList(list);
  const firstTooFew = rankedFirst ? shown.findIndex(({ ranks }) => !ranks) : -1;

  // Sorted by name, the rank still belongs to the main stat
  const rankKey = sorted < 0 ? main : sortKey;
  const rankOf = ({ ranks }: PlayerRow) => ranks?.[stats.indexOf(rankKey)];
  const [best] = team ? list.filter(rankOf).sort((a, b) => rankOf(a)! - rankOf(b)!) : [];

  const width =
    ALWAYS +
    { phone: 0, tablet: TABLET_STATS + (sorted > TABLET_STATS ? 1 : 0), desktop: others.length }[
      screen
    ];

  function pickSort(key: string) {
    // The headings stay in reach further down, but a new order is read from the top
    const table = body.current!.closest("table")!;
    if (table.getBoundingClientRect().top < 0) table.scrollIntoView();
    sortBy(key);
    setIntro(false);
  }

  const toggle = useCallback((slug: string) => {
    setOpen((now) => (now.includes(slug) ? now.filter((s) => s !== slug) : [...now, slug]));
  }, []);

  function showRest() {
    showAll();
    setIntro(false);
    // The button is about to disappear, so a keyboard carries on from the first new player
    requestAnimationFrame(() =>
      body.current?.querySelectorAll<HTMLElement>("th a:first-child")[shown.length]?.focus(),
    );
  }

  const heading = (key: string, text: string) => (
    <button type="button" onClick={() => pickSort(key)}>
      {text}
      <svg className={shared.arrow} viewBox="0 0 10 10" aria-hidden="true">
        <path d="M1 7l4-5 4 5z" />
      </svg>
    </button>
  );
  const sortState = (key: string) => (sortKey === key ? direction : undefined);

  return (
    <section aria-label={`${label} list`}>
      <div className={shared.tools}>
        <label className={shared.field}>
          Find my team
          <select value={team?.team ?? ""} onChange={(event) => setTeam(event.target.value)}>
            <option value="">All teams</option>
            {teams.map((one) => (
              <option key={one.team} value={one.team}>
                {one.name}
              </option>
            ))}
          </select>
        </label>
        <label className={`${shared.field} ${styles.sort}`}>
          Sort by
          <select value={sortKey} onChange={(event) => pickSort(event.target.value)}>
            {stats.map((key) => (
              <option key={key} value={key}>
                {words[key].label}
              </option>
            ))}
            <option value="name">Player</option>
          </select>
        </label>
        <div className={styles.who}>
          <Choices
            label="Who is on the list"
            name="show"
            options={[
              { key: "everyone", label: `Everyone ${wholeNumber(rows.length)}` },
              { key: "ranked", label: `Ranked ${wholeNumber(ranked.length)}` },
            ]}
            chosen={view}
            onChoose={setView}
          />
        </div>
        <div className={shared.answer} aria-live="polite">
          {team && (
            <>
              <p>
                {best ? (
                  <>
                    <strong>{best.name}</strong> ranks {ordinal(rankOf(best)!)} in{" "}
                    {rankedIn(board, rankKey)}
                    {list.length > 1 && `, best of ${list.length} ${team.nickname}`}.
                  </>
                ) : (
                  `No ${team.nickname} ${person} is ranked in ${rankedIn(board, rankKey)}. It takes ${minimum}.`
                )}
              </p>
              <PageLink href={teamPath(team.slug)}>All {team.nickname} stats</PageLink>
            </>
          )}
        </div>
      </div>

      {children}

      <div className="card" hidden={!shown.length}>
        <table
          className={`${shared.table} ${styles.table}`}
          data-intro={intro}
          data-phone-extra={sorted > 0}
          data-full={stats.length > ROOMY_STATS}
        >
          <caption>
            {when} Everyone: {everyone}. Ranked: {minimum}
            {reason}. Ranks go by the sorted column.{" "}
            <a className={shared.phoneMeanings} href="#numbers">
              What the numbers mean
            </a>
          </caption>
          <thead>
            <tr>
              <th scope="col" className={styles.rank}>
                Rank
              </th>
              <th scope="col" className={styles.player} aria-sort={sortState("name")}>
                {heading("name", "Player")}
              </th>
              <th scope="col" className={mainClass} aria-sort={sortState(main)}>
                {heading(main, words[main].label)}
                <StatScaleLabels scale={scale} />
              </th>
              {others.map((key, i) => (
                <th
                  key={key}
                  scope="col"
                  className={statClass(i + 1, sorted)}
                  aria-sort={sortState(key)}
                >
                  {heading(key, words[key].label)}
                </th>
              ))}
              <th scope="col" className={`${shared.more} ${styles.more}`}>
                <span className="sr-only">Details</span>
              </th>
            </tr>
          </thead>
          <tbody ref={body}>
            {shown.map((row, i) => (
              <Fragment key={row.slug}>
                {i === firstTooFew && (
                  <tr className={styles.tooFew}>
                    <td colSpan={width}>{tooFew}</td>
                  </tr>
                )}
                <PlayerTableRow
                  row={row}
                  board={board}
                  stats={stats}
                  team={teams.find((one) => one.team === row.team)!}
                  scale={scale}
                  sorted={sorted}
                  columns={open.includes(row.slug) ? width : 0}
                  onToggle={toggle}
                />
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {hasMore && (
        <button type="button" className={`wide-button ${styles.rest}`} onClick={showRest}>
          Show all {wholeNumber(list.length)} {view === "ranked" && "ranked "}
          {people}
        </button>
      )}
    </section>
  );
}
