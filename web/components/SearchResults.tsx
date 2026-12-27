import { use, useMemo, type ReactNode } from "react";
import { sideBySide } from "@/lib/colors";
import { BOARDS, boardPath, playerPath, splitName } from "@/lib/player-stats";
import {
  isTyped,
  readList,
  search,
  unpack,
  type Marks,
  type Result,
  type SearchFile,
  type SearchPlayer,
  type SearchTeam,
  type Span,
} from "@/lib/search";
import { Jersey, jerseyBlock } from "./Jersey";
import { PageLink } from "./PageLink";
import styles from "./SearchResults.module.css";
import { SectionLinks } from "./SectionLinks";
import { teamPath } from "./TeamLink";
import { HelmetSlash } from "./TeamTile";

type Props = {
  /** The id of the list. A link in it has the same with its place, as in "search-list-0". */
  id: string;
  file: Promise<SearchFile | null>;
  query: string;
  /** The place of the link that Enter opens. */
  chosen: number;
  onChoose: (place: number) => void;
  /** Shown when the names did not arrive. */
  notLoaded: ReactNode;
};

/** What the search panel shows below its field: a few links to start with, and then the matches. */
export function SearchResults({ file: loading, notLoaded, query, ...list }: Props) {
  const file = use(loading);
  const names = useMemo(() => file && readList(file), [file]);
  const found = useMemo(() => names && search(names, query), [names, query]);
  if (!file || !found) return notLoaded;
  if (!isTyped(query)) return <Start file={file} {...list} />;

  const { results, isClose } = found;
  const typed = `“${query.trim()}”`;
  if (!results.length) {
    return (
      <div className={styles.nothing}>
        <p className={styles.title} role="status">
          No player or team matches {typed}
        </p>
        <p>
          There is a page here for {file.players.length.toLocaleString("en-US")} players and
          all {file.teams.length} teams. Look through a full list instead:
        </p>
        <FullLists />
      </div>
    );
  }
  return (
    <>
      <p className={isClose ? styles.title : "sr-only"} role="status">
        {isClose
          ? `No exact match for ${typed}. The closest:`
          : `${results.length} ${results.length === 1 ? "result" : "results"}`}
      </p>
      <div id={list.id} role="listbox" aria-label="Players and teams">
        {results.map((result, place) => (
          <Match
            key={result.player?.slug ?? result.team.slug}
            {...list}
            place={place}
            result={result}
            positions={file.positions}
          />
        ))}
      </div>
    </>
  );
}

type List = Pick<Props, "id" | "chosen" | "onChoose">;

/** Before anything is typed: who had the best games of the week, as on the front page. */
function Start({ file, ...list }: { file: SearchFile } & List) {
  if (!file.best.length) return <FullLists />;
  const title = `${list.id}-title`;
  return (
    <>
      <p id={title} className={styles.title}>
        The best games of week {file.throughWeek}
      </p>
      <div id={list.id} role="listbox" aria-labelledby={title} className={styles.best}>
        {file.best.map(([index, line], place) => {
          const player = unpack(file.players[index]);
          const team = file.teams.find((one) => one.team === player.team)!;
          const [number, ...what] = line.split(" ");
          return (
            <Option key={player.slug} {...list} place={place} team={team} player={player}>
              <span className={styles.name}>{player.name}</span>
              <span className={styles.line}>
                <strong>{number}</strong> {what.join(" ")}
              </span>
            </Option>
          );
        })}
      </div>
    </>
  );
}

type MatchProps = List & { place: number; result: Result; positions: SearchFile["positions"] };

function Match({ result: { team, player, marks }, positions, ...option }: MatchProps) {
  return (
    <Option {...option} team={team} player={player}>
      {player ? (
        <>
          <span className={styles.name}>
            <PlayerName player={player} marks={marks} />
          </span>
          <span className={styles.about}>
            {positions[player.position]} ·{" "}
            <span className={styles.playsFor}>
              <span className={styles.stripe} style={{ background: sideBySide(team.colors) }} />
              {team.nickname}
            </span>
          </span>
        </>
      ) : (
        <>
          <span className={styles.name}>
            <Marked text={team.name} spans={marks.name} />
          </span>
          <span className={styles.about}>
            <Marked text={team.team} spans={marks.other && [marks.other]} /> · {team.division}
          </span>
        </>
      )}
    </Option>
  );
}

type OptionProps = List & {
  place: number;
  team: SearchTeam;
  player?: SearchPlayer;
  children: ReactNode;
};

/**
 * A link to a player or a team. The arrow keys, the pointer and the focus all choose it, and then
 * it is a block in the team's colors, as on the rest of the site.
 */
function Option({ id, place, chosen, onChoose, team, player, children }: OptionProps) {
  const isChosen = place === chosen;
  const choose = () => onChoose(place);
  return (
    <PageLink
      id={`${id}-${place}`}
      role="option"
      aria-selected={isChosen}
      className={isChosen ? `lit ${styles.option}` : styles.option}
      style={isChosen ? jerseyBlock(team.colors) : undefined}
      href={player ? playerPath(player.slug) : teamPath(team.slug)}
      onPointerMove={choose}
      onFocus={choose}
    >
      {player ? (
        <Jersey number={player.number} position={player.position} colors={team.colors} />
      ) : (
        <span className={styles.team} style={jerseyBlock(team.colors)}>
          <HelmetSlash colors={team.colors} />
        </span>
      )}
      <span className={styles.words}>{children}</span>
      {isChosen && (
        <span className={styles.end} aria-hidden="true">
          <kbd>Enter</kbd>
          <HelmetSlash colors={team.colors} />
        </span>
      )}
    </PageLink>
  );
}

/** The name with what was typed marked. The nickname appears only when it is what matched. */
function PlayerName({ player, marks }: { player: SearchPlayer; marks: Marks }) {
  const { name, nickname = "" } = player;
  if (!marks.other) return <Marked text={name} spans={marks.name} />;
  const { first, last } = splitName(name);
  return (
    <>
      {first} “<Marked text={nickname} spans={[marks.other]} />” {last}
    </>
  );
}

function Marked({ text, spans = [] }: { text: string; spans?: Span[] }) {
  const parts: ReactNode[] = [];
  let end = 0;
  for (const [from, to] of [...spans].sort(([a], [b]) => a - b)) {
    parts.push(text.slice(end, from), <mark key={from}>{text.slice(from, to)}</mark>);
    end = to;
  }
  return [...parts, text.slice(end)];
}

function FullLists() {
  const links = BOARDS.map(({ key, label }) => ({ href: boardPath(key), label }));
  return (
    <SectionLinks label="Full lists" links={[...links, { href: "/teams/", label: "All teams" }]} />
  );
}
