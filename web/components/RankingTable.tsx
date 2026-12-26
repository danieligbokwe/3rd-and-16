"use client";

import { Fragment, useState, type ReactNode } from "react";
import type { RankedTeam, TeamIdentity } from "@/lib/data";
import { scoreScale, type Scale } from "@/lib/scale";
import { definitionId, formatValue, MEASURES, type Direction } from "@/lib/units";
import { count, ordinal } from "@/lib/words";
import { Moved } from "./Moved";
import { PageLink } from "./PageLink";
import styles from "./ranking.module.css";
import { ScaleLabels, ScoreBar } from "./ScoreBar";
import { TeamLink, teamPath } from "./TeamLink";
import { Trend } from "./Trend";
import { useSortParam, useTeamParam } from "./useAddress";
import { useVisibleColumns } from "./useVisibleColumns";

type RankingRow = RankedTeam & TeamIdentity;

/** On a phone, an `extra` column shows only while the table is sorted by it. */
type Column = { key: string; label: string; bestFirst: Direction; extra?: boolean };

const BASE_COLUMNS: Column[] = [
  { key: "rank", label: "Rank", bestFirst: "ascending" },
  { key: "name", label: "Team", bestFirst: "ascending" },
  { key: "score", label: "Score", bestFirst: "descending" },
];

const measure = (row: RankingRow, key: string) => row.parts[key] ?? row.stats[key] ?? null;

function sortRows(rows: RankingRow[], key: string, direction: Direction) {
  const sign = direction === "ascending" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (key === "name") return sign * a.name.localeCompare(b.name);
    if (key === "rank") return sign * (a.rank - b.rank);
    const [x, y] = key === "score" ? [a.score, b.score] : [measure(a, key), measure(b, key)];
    // Missing numbers go last whichever way the table is sorted
    if (x === null || y === null) return Number(x === null) - Number(y === null) || a.rank - b.rank;
    return sign * (x - y) || a.rank - b.rank;
  });
}

type Props = {
  label: string;
  rows: RankingRow[];
  /** Keys of the parts and stats this ranking shows beside its score. */
  measures: string[];
  season: number;
  throughWeek: number;
  trendFromWeek: number;
  /** How many games nobody recorded pressure in, so the scores go without it there. */
  gamesLeftOut: number;
  /** Shown just above the table. */
  children?: ReactNode;
};

export function RankingTable(props: Props) {
  const { label, rows, measures, season, throughWeek, trendFromWeek, gamesLeftOut, children } =
    props;
  const extras: Column[] = measures.map((key) => ({ key, extra: true, ...MEASURES[key] }));
  const columns = [...BASE_COLUMNS, ...extras];
  // Early in a season there is only one weekly score, which is a dot rather than a trend
  const hasTrend = rows.every((row) => row.trend.length > 1);
  const visibleColumns = useVisibleColumns(extras.length, hasTrend);
  const [param, setTeam] = useTeamParam();
  const mine = rows.find((row) => row.team === param);
  const { sortKey, direction, sortBy } = useSortParam(columns, "rank");
  // The bars grow out from the line once, on load, and not again after a sort
  const [intro, setIntro] = useState(true);
  const [open, setOpen] = useState<string[]>([]);
  const scale = scoreScale(rows.flatMap((row) => [row.score, ...row.trend]));

  function pickSort(key: string) {
    sortBy(key);
    setIntro(false);
  }

  function toggle(team: string) {
    setOpen((now) => (now.includes(team) ? now.filter((t) => t !== team) : [...now, team]));
  }

  function columnClass({ key, label, extra }: Column) {
    if (!extra) return styles[key];
    // A long title gets a wider column, or it would wrap into five lines
    const width = label.length > 20 ? styles.longTitle : "";
    return `${styles.measure} ${width} ${key === sortKey ? "" : styles.wide}`;
  }

  return (
    <section aria-label={`${label} ranking`}>
      <div className={styles.tools}>
        <label className={styles.field}>
          Find my team
          <select value={mine?.team ?? ""} onChange={(event) => setTeam(event.target.value)}>
            <option value="">All teams</option>
            {sortRows(rows, "name", "ascending").map((row) => (
              <option key={row.team} value={row.team}>
                {row.name}
              </option>
            ))}
          </select>
        </label>
        <label className={`${styles.field} ${styles.phoneSort}`}>
          Sort by
          <select value={sortKey} onChange={(event) => pickSort(event.target.value)}>
            {columns.map((column) => (
              <option key={column.key} value={column.key}>
                {column.label}
              </option>
            ))}
          </select>
        </label>
        <div className={styles.answer} aria-live="polite">
          {mine && <MyTeam row={mine} size={rows.length} throughWeek={throughWeek} />}
        </div>
      </div>

      {children}

      <div className="card">
        <table
          className={styles.table}
          data-intro={intro}
          data-phone-extra={extras.some(({ key }) => key === sortKey)}
        >
          <caption>
            {season} regular season, through week {throughWeek}. All {rows.length} teams, no minimum
            plays. Right of the yellow line is better than average, left is worse.
            {rows.some(({ moved }) => moved !== null) &&
              ` Arrows show places moved since week ${throughWeek - 1}.`}
            {!hasTrend && " A weekly trend starts once there are more weeks to compare."}
            {gamesLeftOut > 0 && (
              <>
                {" "}
                Scores go without pressure numbers in{" "}
                <a href={`#${definitionId("left_out")}`}>{count(gamesLeftOut, "game")}</a>, because
                nobody recorded them.
              </>
            )}{" "}
            <a className={styles.phoneMeanings} href="#numbers">
              What the numbers mean
            </a>
          </caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={columnClass(column)}
                  aria-sort={sortKey === column.key ? direction : undefined}
                >
                  <button type="button" onClick={() => pickSort(column.key)}>
                    {column.label}
                    <svg className={styles.arrow} viewBox="0 0 10 10" aria-hidden="true">
                      <path d="M1 7l4-5 4 5z" />
                    </svg>
                  </button>
                  {column.key === "score" && <ScaleLabels scale={scale} />}
                </th>
              ))}
              {hasTrend && (
                <th scope="col" className={styles.trend}>
                  Weekly trend
                </th>
              )}
              <th scope="col" className={styles.more}>
                <span className="sr-only">Details</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sortRows(rows, sortKey, direction).map((row) => {
              const isOpen = open.includes(row.team);
              const detailsId = `details-${row.team}`;
              return (
                <Fragment key={row.team}>
                  {/* The team's name is a link to its page. Anywhere else on the row opens the
                    details, so a thumb cannot miss. For keyboards and screen readers the button
                    at the end does the same job, and its click reaches the row. */}
                  <tr
                    id={`team-${row.team}`}
                    className={styles.row}
                    data-mine={row === mine}
                    onClick={(event) => {
                      if (!(event.target as Element).closest("a")) toggle(row.team);
                    }}
                  >
                    <td className={styles.rank}>
                      <span>{row.rank}</span>
                      <Moved places={row.moved} />
                    </td>
                    <th scope="row" className={styles.name}>
                      <TeamLink team={row} name="responsive" />
                    </th>
                    <td className={styles.score}>
                      <ScoreBar score={row.score} scale={scale} colors={row.colors} />
                    </td>
                    {extras.map((column) => (
                      <td key={column.key} className={columnClass(column)}>
                        <Value row={row} measureKey={column.key} />
                      </td>
                    ))}
                    {hasTrend && (
                      <td className={styles.trend}>
                        <Trend
                          scores={row.trend}
                          scale={scale}
                          colors={row.colors}
                          width={80}
                          height={36}
                        />
                      </td>
                    )}
                    <td className={styles.more}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={isOpen ? detailsId : undefined}
                      >
                        <span className="sr-only">{row.nickname} details</span>
                        <svg viewBox="0 0 12 12" aria-hidden="true">
                          <path d="M2 4l4 4 4-4" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr id={detailsId} className={styles.details} data-mine={row === mine}>
                      <td colSpan={visibleColumns}>
                        <Details
                          row={row}
                          measures={measures}
                          firstWeek={trendFromWeek}
                          hasTrend={hasTrend}
                          scale={scale}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Value({ row, measureKey }: { row: RankingRow; measureKey: string }) {
  const value = measure(row, measureKey);
  if (value !== null) return formatValue(measureKey, value);
  return <span className={styles.missing}>{formatValue(measureKey, null)}</span>;
}

type MyTeamProps = { row: RankingRow; size: number; throughWeek: number };

function MyTeam({ row, size, throughWeek }: MyTeamProps) {
  function goToRow() {
    const element = document.getElementById(`team-${row.team}`);
    element?.scrollIntoView({ block: "center" });
    element?.querySelector("button")?.focus({ preventScroll: true });
  }

  let move = "";
  if (row.moved === 0) move = ", same rank as last week";
  else if (row.moved !== null) {
    const places = count(Math.abs(row.moved), "place");
    move = `, ${row.moved > 0 ? "up" : "down"} ${places} since week ${throughWeek - 1}`;
  }

  return (
    <>
      <p>
        The {row.nickname} are <strong>{ordinal(row.rank)}</strong> of {size} with a score of{" "}
        <strong>{row.score}</strong>
        {move}.
      </p>
      <button type="button" onClick={goToRow}>
        Go to their row
      </button>
    </>
  );
}

type DetailsProps = {
  row: RankingRow;
  measures: string[];
  firstWeek: number;
  hasTrend: boolean;
  scale: Scale;
};

function Details({ row, measures, firstWeek, hasTrend, scale }: DetailsProps) {
  return (
    <div className={styles.detailBox}>
      <dl className={styles.phoneStats}>
        {measures.map((key) => (
          <div key={key}>
            <dt>
              <a href={`#${definitionId(key)}`}>{MEASURES[key].label}</a>
            </dt>
            <dd>{formatValue(key, measure(row, key))}</dd>
          </div>
        ))}
      </dl>
      <h2>{row.nickname} score after each week</h2>
      {hasTrend && (
        <div className={styles.detailTrend}>
          <Trend scores={row.trend} scale={scale} colors={row.colors} width={300} height={72} />
        </div>
      )}
      <ol className={styles.weeks}>
        {row.trend.map((score, i) => (
          <li key={i}>
            <span>Wk {firstWeek + i}</span> {score}
          </li>
        ))}
      </ol>
      <PageLink className={styles.teamPage} href={teamPath(row.slug)}>
        See all {row.nickname} stats
      </PageLink>
    </div>
  );
}
