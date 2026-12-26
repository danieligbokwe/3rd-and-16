import type { Metadata } from "next";
import { PageLink } from "@/components/PageLink";
import { BandHeading, PlayerBand } from "@/components/PlayerBand";
import { teamPath } from "@/components/TeamLink";
import { season, smallSample, teamByCode, throughWeek } from "@/lib/data";
import { pageMetadata } from "@/lib/metadata";
import { pageOf } from "@/lib/player-pages";
import { BOARDS } from "@/lib/player-stats";
import { answer, minimumWords, positionWords } from "@/lib/player-words";
import { boardByKey, players, type Player } from "@/lib/players";
import { listOf } from "@/lib/words";
import { Career } from "./Career";
import { Compared, comparedTitle } from "./Compared";
import { Facts } from "./Facts";
import { Fields } from "./Fields";
import { Games, Penalties } from "./Games";
import { JumpLinks } from "./JumpLinks";
import styles from "./page.module.css";
import { shownBoards, sideJobs } from "./parts";
import { Section } from "./Section";
import { MainNumbers, OtherNumbers } from "./SeasonNumbers";
import { MEASURED, splitBoards, Splits } from "./Splits";
import splitStyles from "./Splits.module.css";
import { Teammates } from "./Teammates";
import { WeekByWeek } from "./WeekByWeek";
import { choicesFor, weeksOf } from "./weeks";
import { standsOut } from "./words";

type Props = { params: Promise<{ slug: string }> };

// Any other address is the 404 page
export const dynamicParams = false;

export function generateStaticParams() {
  return players.map(({ slug }) => ({ slug }));
}

async function findPlayer({ params }: Props): Promise<Player> {
  const { slug } = await params;
  const player = players.find((one) => one.slug === slug);
  if (!player) throw new Error(`There is no player called ${slug}`);
  return player;
}

/** The one thing to know about the player's season, after their name. */
function finding(player: Player): string {
  const { compare } = pageOf(player);
  return compare ? standsOut(compare) : answer(player);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const player = await findPlayer(props);
  return pageMetadata(
    `${player.name} stats, ${season} week ${throughWeek}`,
    `${player.name} ${finding(player)}. Every game, where every play went, and the whole career.`,
  );
}

export default async function PlayerPage(props: Props) {
  const player = await findPlayer(props);
  const page = pageOf(player);
  const { colors, ...team } = teamByCode(player.team);
  const [main, ...others] = shownBoards(player);
  const { minimum } = boardByKey(main);
  const { qualified } = player.boards[main]!;
  const { people } = BOARDS.find(({ key }) => key === main)!;
  const side = sideJobs(player);
  const earlier = [...new Set(player.weeks.map((game) => game.team))]
    .filter((code) => code !== player.team)
    .map((code) => [code, teamByCode(code).colors]);
  // Nobody records where a tackle happened, so defenders have no field and no splits
  const splits = splitBoards(player, page.splits);

  const parts = [
    { href: "#season", label: "Season" },
    { href: "#weeks", label: "Weeks" },
    ...(splits.length ? [{ href: "#field", label: "Field" }] : []),
    { href: "#compared", label: "Compared" },
    ...(splits.length ? [{ href: "#splits", label: "Splits" }] : []),
    { href: "#games", label: "Games" },
    { href: "#career", label: "Career" },
    { href: "#teammates", label: "Teammates" },
  ];

  return (
    <>
      <PlayerBand player={player}>
        <p className={styles.role}>
          <span>{positionWords(player.position)}, </span>
          <PageLink href={teamPath(team.slug)}>{team.name}</PageLink>
        </p>
        <BandHeading name={player.name}>{finding(player)}</BandHeading>
        {smallSample && <p className="early">{smallSample}</p>}
      </PlayerBand>

      <div className="wrap">
        <Facts player={player} page={page} />
        <JumpLinks links={parts} />

        <Section id="season" title={`The ${season} season`}>
          <p className={styles.about}>
            Regular season, through week {throughWeek}, with the rank in the league.{" "}
            {minimum &&
              `Averages are ranked among ${people} with at least ${minimumWords(main, minimum)}${qualified ? "" : `, so ${player.name} has no rank for them`}.`}
          </p>
          <MainNumbers player={player} board={main} colors={colors} />
          {others.map((board) => (
            <OtherNumbers key={board} player={player} board={board} colors={colors} />
          ))}
          {side.length > 0 && <p className={styles.also}>Also {listOf(side)}.</p>}
        </Section>

        <Section id="weeks" title="Week by week">
          <WeekByWeek
            weeks={weeksOf(player)}
            choices={choicesFor(player)}
            colors={colors}
            earlier={Object.fromEntries(earlier)}
          />
        </Section>

        <Fields player={player} zones={page.zones} colors={colors} />

        <Section id="compared" title={comparedTitle(page.compare)}>
          <Compared player={player} compare={page.compare} colors={colors} />
        </Section>

        {splits.length > 0 && (
          <Section id="splits" title="By situation">
            <div className={splitStyles.splits}>
              {splits.map((board) => (
                <Splits
                  key={board}
                  board={board}
                  rows={page.splits[board]!}
                  average={player.boards[board]!.stats[MEASURED[board].points].value}
                  colors={colors}
                  isOnlyBoard={splits.length === 1}
                />
              ))}
            </div>
          </Section>
        )}

        <Section id="games" title="Every game">
          <Games player={player} />
          <Penalties penalties={page.penalties} />
        </Section>

        <Section id="career" title="Career">
          <Career player={player} career={page.career} />
        </Section>

        <Section id="teammates" title={`More ${team.nickname}`}>
          <Teammates player={player} />
        </Section>
      </div>
    </>
  );
}
