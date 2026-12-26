"use client";

import { Fragment, useRef, useState, type ReactNode } from "react";
import type { TeamIdentity } from "@/lib/data";
import {
  bestFirst,
  BOARDS,
  formatStat,
  PLAYER_STATS,
  playerPath,
  statId,
  type BoardKey,
} from "@/lib/player-stats";
import type { Stat } from "@/lib/players";
import type { Direction } from "@/lib/units";
import { ordinal } from "@/lib/words";
import { PageLink } from "./PageLink";
import { PlayerLink, type PlayerIdentity } from "./PlayerLink";
import styles from "./PlayerTable.module.css";
import { Rank } from "./Rank";
import shared from "./ranking.module.css";
import { StatBar, statScale, StatScaleLabels } from "./StatBar";
import { TeamLink, teamPath } from "./TeamLink";
import { useScreen } from "./useScreen";
import { useTeamParam } from "./useTeamParam";

/** One player on a full list. `team` is a code, so the 32 teams are sent to the browser only once. */
export type PlayerRow = PlayerIdentity & { team: string; stats: Record<string, Stat> };

/** A long list opens with this many players. One that is only a little longer is shown whole. */
const FIRST_ROWS = 25;
const SPARE_ROWS = 10;
/** Stats a tablet has room for beside the main one, as well as the one the list is sorted by. */
const TABLET_STATS = 2;
/** Rank, player, one number and the details button are on every screen. */
const ALWAYS = 4;

function sortRows(rows: PlayerRow[], key: string, main: string, direction: Direction) {
  const sign = direction === "ascending" ? 1 : -1;
  const value = (row: PlayerRow, stat: string) => row.stats[stat].value;
  return [...rows].sort((a, b) => {
    if (key === "name") return sign * a.name.localeCompare(b.name);
    const [x, y] = [value(a, key), value(b, key)];
    // Missing numbers go last whichever way the table is sorted
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return sign * (x - y) || (value(b, main) ?? 0) - (value(a, main) ?? 0);
  });
}

type Props = {
  board: BoardKey;
  /** Keys in column order. The first is the main one, which gets the bars. */
  stats: string[];
  rows: PlayerRow[];
  teams: TeamIdentity[];
  /** Season, week and who is listed. */
  caption: string;
  /** What to say when a team has nobody on the list. */
  minimum: string;
  /** Shown just above the table. */
  children?: ReactNode;
};

export function PlayerTable({ board, stats, rows, teams, caption, minimum, children }: Props) {
  const { label, people, person } = BOARDS.find(({ key }) => key === board)!;
  const [main, ...others] = stats;
  const words = PLAYER_STATS[board];
  const screen = useScreen();
  const [param, setTeam] = useTeamParam();
  const team = teams.find((one) => one.team === param);
  const [sortKey, setSortKey] = useState(main);
  const [direction, setDirection] = useState<Direction>(bestFirst(board, main));
  // The bars grow out from zero once, on load, and not again after a sort
  const [intro, setIntro] = useState(true);
  const [open, setOpen] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(rows.length <= FIRST_ROWS + SPARE_ROWS);
  const body = useRef<HTMLTableSectionElement>(null);

  const scale = statScale(rows.map((row) => row.stats[main].value ?? 0));
  const colorsOf = (code: string) => teams.find((one) => one.team === code)!.colors;
  // Sorted by name, the rank still belongs to the main stat
  const rankKey = sortKey === "name" ? main : sortKey;
  const sorted = sortRows(rows, sortKey, main, direction).filter(
    (row) => !team || row.team === team.team,
  );
  const shown = showAll || team ? sorted : sorted.slice(0, FIRST_ROWS);

  const isExtra = others.includes(sortKey);
  const extras = {
    phone: 0,
    tablet: TABLET_STATS + (others.indexOf(sortKey) >= TABLET_STATS ? 1 : 0),
    desktop: others.length,
  }[screen];

  function sortBy(key: string) {
    const first = key === "name" ? "ascending" : bestFirst(board, key);
    const flipped = direction === "ascending" ? "descending" : "ascending";
    setDirection(key === sortKey ? flipped : first);
    setSortKey(key);
    setIntro(false);
  }

  function toggle(slug: string) {
    setOpen((now) => (now.includes(slug) ? now.filter((s) => s !== slug) : [...now, slug]));
  }

  function showRest() {
    setShowAll(true);
    setIntro(false);
    // The button is about to disappear, so a keyboard carries on from the first new player
    requestAnimationFrame(() =>
      body.current?.rows[FIRST_ROWS + open.length]?.querySelector("a")?.focus(),
    );
  }

  /** Stats beyond the first few show on a small screen only while the list is sorted by them. */
  function statClass(key: string) {
    const names = [shared.measure];
    if (key !== sortKey) {
      names.push(shared.wide);
      if (others.indexOf(key) >= TABLET_STATS) names.push(styles.widest);
    }
    return names.join(" ");
  }

  const heading = (key: string, text: string) => (
    <button type="button" onClick={() => sortBy(key)}>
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
          <select value={sortKey} onChange={(event) => sortBy(event.target.value)}>
            {stats.map((key) => (
              <option key={key} value={key}>
                {words[key].label}
              </option>
            ))}
            <option value="name">Player</option>
          </select>
        </label>
        <div className={shared.answer} aria-live="polite">
          {team && (
            <>
              <p>
                {sorted.length ? (
                  <>
                    <strong>{sorted.length}</strong> {team.nickname}{" "}
                    {sorted.length === 1 ? person : people} listed.
                  </>
                ) : (
                  `No ${team.nickname} ${person} is listed. ${minimum}`
                )}
              </p>
              <PageLink href={teamPath(team.slug)}>All {team.nickname} stats</PageLink>
            </>
          )}
        </div>
      </div>

      {children}

      <table
        className={`${shared.table} ${styles.table}`}
        data-intro={intro}
        data-phone-extra={isExtra}
        hidden={!shown.length}
      >
        <caption>
          {caption} Rank is for the column the list is sorted by.{" "}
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
            <th scope="col" className={shared.score} aria-sort={sortState(main)}>
              {heading(main, words[main].label)}
              <StatScaleLabels scale={scale} />
            </th>
            {others.map((key) => (
              <th key={key} scope="col" className={statClass(key)} aria-sort={sortState(key)}>
                {heading(key, words[key].label)}
              </th>
            ))}
            <th scope="col" className={shared.more}>
              <span className="sr-only">Details</span>
            </th>
          </tr>
        </thead>
        <tbody ref={body}>
          {shown.map((row) => {
            const isOpen = open.includes(row.slug);
            const detailsId = `details-${row.slug}`;
            const rowTeam = teams.find((one) => one.team === row.team)!;
            const { value } = row.stats[main];
            return (
              <Fragment key={row.slug}>
                {/* The names are links. Anywhere else on the row opens the details, so a thumb
                    cannot miss. For keyboards and screen readers the button at the end does the
                    same job, and its click reaches the row. */}
                <tr
                  className={shared.row}
                  onClick={(event) => {
                    if (!(event.target as Element).closest("a")) toggle(row.slug);
                  }}
                >
                  <td className={styles.rank}>{row.stats[rankKey].rank}</td>
                  <th scope="row" className={styles.player}>
                    <PlayerLink player={row} colors={rowTeam.colors} />
                    <PageLink className={styles.code} href={teamPath(rowTeam.slug)}>
                      <span aria-hidden="true">{row.team}</span>
                      <span className="sr-only">{rowTeam.name}</span>
                    </PageLink>
                  </th>
                  <td className={shared.score}>
                    <StatBar value={value ?? 0} scale={scale} colors={rowTeam.colors}>
                      {formatStat(board, main, value)}
                    </StatBar>
                  </td>
                  {others.map((key) => (
                    <td key={key} className={statClass(key)}>
                      {formatStat(board, key, row.stats[key].value)}
                    </td>
                  ))}
                  <td className={shared.more}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={isOpen ? detailsId : undefined}
                    >
                      <span className="sr-only">{row.name} details</span>
                      <svg viewBox="0 0 12 12" aria-hidden="true">
                        <path d="M2 4l4 4 4-4" />
                      </svg>
                    </button>
                  </td>
                </tr>
                {isOpen && (
                  <tr id={detailsId} className={shared.details}>
                    <td colSpan={ALWAYS + extras}>
                      <Details board={board} stats={stats} row={row} team={rowTeam} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>

      {shown.length < sorted.length && (
        <button type="button" className={styles.rest} onClick={showRest}>
          Show all {sorted.length} {people}
        </button>
      )}
    </section>
  );
}

type DetailsProps = { board: BoardKey; stats: string[]; row: PlayerRow; team: TeamIdentity };

/** Every stat with its league rank, then where to go next. */
function Details({ board, stats, row, team }: DetailsProps) {
  return (
    <div className={styles.details}>
      <dl>
        {stats.map((key) => {
          const { value, rank } = row.stats[key];
          return (
            <div key={key}>
              <dt>
                <a href={`#${statId(board, key)}`}>{PLAYER_STATS[board][key].label}</a>
              </dt>
              <dd>
                {formatStat(board, key, value)}
                {rank !== null && <Rank rank={rank} colors={team.colors} />}
              </dd>
            </div>
          );
        })}
      </dl>
      <div className={styles.onward}>
        <PageLink href={playerPath(row.slug)}>Every {row.name} game</PageLink>
        <TeamLink team={team} />
      </div>
    </div>
  );
}
