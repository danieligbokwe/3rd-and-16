"use client";

import { Fragment, useState } from "react";
import type { LineTeam, OffensiveLine } from "@/lib/offensive-line";
import { AVERAGE, MIDDLE, scoreScale, tone, type Scale } from "@/lib/scale";
import { count, ordinal } from "@/lib/words";
import styles from "./ranking.module.css";
import { Trend } from "./Trend";
import { useTeamParam } from "./useTeamParam";
import { useVisibleColumns } from "./useVisibleColumns";

type SortKey =
  | "rank"
  | "name"
  | "score"
  | "pass_block"
  | "run_block"
  | "pressure_rate"
  | "run_success_rate";
type Direction = "ascending" | "descending";
/** On a phone, an `extra` column shows only while the table is sorted by it. */
type Column = { key: SortKey; label: string; bestFirst: Direction; extra?: boolean };

const COLUMNS: Column[] = [
  { key: "rank", label: "Rank", bestFirst: "ascending" },
  { key: "name", label: "Team", bestFirst: "ascending" },
  { key: "score", label: "Score", bestFirst: "descending" },
  { key: "pass_block", label: "Pass block", bestFirst: "descending", extra: true },
  { key: "run_block", label: "Run block", bestFirst: "descending", extra: true },
  { key: "pressure_rate", label: "Pressure allowed", bestFirst: "ascending", extra: true },
  { key: "run_success_rate", label: "Run success", bestFirst: "descending", extra: true },
];
const EXTRAS = COLUMNS.filter((column) => column.extra);

function show(team: LineTeam, key: SortKey) {
  return key === "pressure_rate" || key === "run_success_rate"
    ? `${team[key].toFixed(1)}%`
    : team[key];
}

function sortTeams(teams: LineTeam[], key: SortKey, direction: Direction) {
  const sign = direction === "ascending" ? 1 : -1;
  return [...teams].sort((a, b) => {
    const order = key === "name" ? a.name.localeCompare(b.name) : a[key] - b[key];
    return sign * order || a.rank - b.rank;
  });
}

export function RankingTable({ line }: { line: OffensiveLine }) {
  const { teams } = line;
  const visibleColumns = useVisibleColumns();
  const [param, setTeam] = useTeamParam();
  const mine = teams.find((team) => team.team === param);
  const [sortKey, setSortKey] = useState<SortKey>("rank");
  const [direction, setDirection] = useState<Direction>("ascending");
  // The bars grow out from the line once, on load, and not again after a sort
  const [intro, setIntro] = useState(true);
  const [open, setOpen] = useState<string[]>([]);
  const scale = scoreScale(teams.flatMap((team) => [team.score, ...team.trend]));

  function sortBy(column: Column) {
    const flipped = direction === "ascending" ? "descending" : "ascending";
    setDirection(column.key === sortKey ? flipped : column.bestFirst);
    setSortKey(column.key);
    setIntro(false);
  }

  function toggle(team: string) {
    setOpen((now) => (now.includes(team) ? now.filter((t) => t !== team) : [...now, team]));
  }

  function columnClass({ key, extra }: Column) {
    if (!extra) return styles[key];
    return key === sortKey ? styles.number : `${styles.number} ${styles.wide}`;
  }

  return (
    <section aria-label="Offensive line ranking">
      <div className={styles.tools}>
        <label className={styles.field}>
          Find my team
          <select value={mine?.team ?? ""} onChange={(event) => setTeam(event.target.value)}>
            <option value="">All teams</option>
            {sortTeams(teams, "name", "ascending").map((team) => (
              <option key={team.team} value={team.team}>
                {team.name}
              </option>
            ))}
          </select>
        </label>
        <label className={`${styles.field} ${styles.phoneSort}`}>
          Sort by
          <select
            value={sortKey}
            onChange={(event) => {
              const column = COLUMNS.find(({ key }) => key === event.target.value);
              if (column) sortBy(column);
            }}
          >
            {COLUMNS.map(({ key, label }) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className={styles.answer} aria-live="polite">
          {mine && <MyTeam team={mine} teams={teams} />}
        </div>
      </div>

      <table
        className={styles.table}
        data-intro={intro}
        data-phone-extra={EXTRAS.some(({ key }) => key === sortKey)}
      >
        <caption>
          {line.season} regular season, through week {line.through_week}. All {teams.length} teams,
          no minimum. Yellow line: average. Blue: better. Red: worse. Grey: within {MIDDLE} points of
          average. <a href="#numbers">What the numbers mean</a>
        </caption>
        <thead>
          <tr>
            {COLUMNS.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={columnClass(column)}
                aria-sort={sortKey === column.key ? direction : undefined}
              >
                <button type="button" onClick={() => sortBy(column)}>
                  {column.label}
                  <svg className={styles.arrow} viewBox="0 0 10 10" aria-hidden="true">
                    <path d="M1 7l4-5 4 5z" />
                  </svg>
                </button>
                {column.key === "score" && <ScaleLabels scale={scale} />}
              </th>
            ))}
            <th scope="col" className={styles.trend}>
              Weekly trend
            </th>
            <th scope="col" className={styles.more}>
              <span className="sr-only">Details</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sortTeams(teams, sortKey, direction).map((team) => {
            const isOpen = open.includes(team.team);
            return (
              <Fragment key={team.team}>
                {/* The row takes the click so a thumb can land anywhere on it. The button inside
                    makes it work from a keyboard, and its click reaches the row. */}
                <tr
                  id={`team-${team.team}`}
                  className={styles.row}
                  data-mine={team === mine}
                  onClick={() => toggle(team.team)}
                >
                  <td className={styles.rank}>
                    {team.rank}
                    <Moved places={team.moved} />
                  </td>
                  <th scope="row" className={styles.name}>
                    <span className={styles.swatch} style={{ background: team.color }} />
                    <span className={styles.fullName}>{team.name}</span>
                    <span className={styles.nickname}>{team.nickname}</span>
                  </th>
                  <td className={styles.score}>
                    <ScoreBar score={team.score} scale={scale} />
                  </td>
                  {EXTRAS.map((column) => (
                    <td key={column.key} className={columnClass(column)}>
                      {show(team, column.key)}
                    </td>
                  ))}
                  <td className={styles.trend}>
                    <Trend scores={team.trend} scale={scale} width={80} height={36} />
                  </td>
                  <td className={styles.more}>
                    <button type="button" aria-expanded={isOpen}>
                      <span className="sr-only">{team.nickname} details</span>
                      <svg viewBox="0 0 12 12" aria-hidden="true">
                        <path d="M2 4l4 4 4-4" />
                      </svg>
                    </button>
                  </td>
                </tr>
                {isOpen && (
                  <tr className={styles.details} data-mine={team === mine}>
                    <td colSpan={visibleColumns}>
                      <Details team={team} firstWeek={line.trend_from_week} scale={scale} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function MyTeam({ team, teams }: { team: LineTeam; teams: LineTeam[] }) {
  const places = count(Math.abs(team.moved), "place");
  const move =
    team.moved === 0 ? "same as last week" : `${team.moved > 0 ? "up" : "down"} ${places} this week`;

  function goToRow() {
    const row = document.getElementById(`team-${team.team}`);
    row?.scrollIntoView({ block: "center" });
    row?.querySelector("button")?.focus({ preventScroll: true });
  }

  return (
    <>
      <p>
        The {team.nickname} are <strong>{ordinal(team.rank)}</strong> of {teams.length} with a score
        of <strong>{team.score}</strong>, {move}.
      </p>
      <button type="button" onClick={goToRow}>
        Go to their row
      </button>
    </>
  );
}

function ScaleLabels({ scale }: { scale: Scale }) {
  return (
    <span className={styles.labels} aria-hidden="true">
      {scale.marks.map((mark) => (
        <span key={mark} data-average={mark === AVERAGE} style={{ left: `${scale.at(mark)}%` }}>
          {mark}
        </span>
      ))}
    </span>
  );
}

function ScoreBar({ score, scale }: { score: number; scale: Scale }) {
  const from = scale.at(Math.min(score, AVERAGE));
  const to = scale.at(Math.max(score, AVERAGE));
  return (
    <span className={styles.scoreCell}>
      <span className={styles.scoreNumber}>{score}</span>
      <span className={styles.track} aria-hidden="true">
        {scale.marks.map((mark) => (
          <span
            key={mark}
            className={styles.mark}
            data-average={mark === AVERAGE}
            style={{ left: `${scale.at(mark)}%` }}
          />
        ))}
        <span
          className={styles.bar}
          data-tone={tone(score)}
          data-side={score < AVERAGE ? "left" : "right"}
          style={{ left: `${from}%`, width: `${to - from}%` }}
        />
      </span>
    </span>
  );
}

function Moved({ places }: { places: number }) {
  if (places === 0) return null;
  const up = places > 0;
  return (
    <span className={styles.moved}>
      <svg viewBox="0 0 10 10" aria-hidden="true" data-up={up}>
        <path d="M1 8l4-6 4 6z" />
      </svg>
      <span className="sr-only">{up ? "up" : "down"} </span>
      {Math.abs(places)}
    </span>
  );
}

type DetailsProps = { team: LineTeam; firstWeek: number; scale: Scale };

function Details({ team, firstWeek, scale }: DetailsProps) {
  return (
    <div className={styles.detailBox}>
      <dl className={styles.phoneStats}>
        {EXTRAS.map(({ key, label }) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{show(team, key)}</dd>
          </div>
        ))}
      </dl>
      <h3>{team.nickname} score after each week</h3>
      <div className={styles.detailTrend}>
        <Trend scores={team.trend} scale={scale} width={300} height={72} />
      </div>
      <ol className={styles.weeks}>
        {team.trend.map((score, i) => (
          <li key={i}>
            <span>Wk {firstWeek + i}</span> {score}
          </li>
        ))}
      </ol>
    </div>
  );
}
