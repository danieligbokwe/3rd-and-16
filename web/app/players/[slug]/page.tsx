import type { Metadata } from "next";
import { PageLink } from "@/components/PageLink";
import { PhotoCredit } from "@/components/PlayerArt";
import { BandHeading, PlayerBand } from "@/components/PlayerBand";
import { teamPath } from "@/components/TeamLink";
import { teamLight } from "@/lib/colors";
import { season, smallSample, teamByCode, throughWeek } from "@/lib/data";
import { pageMetadata } from "@/lib/metadata";
import { nicknameOf } from "@/lib/nicknames";
import { pageOf } from "@/lib/player-pages";
import { splitName } from "@/lib/player-stats";
import { answer, minimumWords, positionWords } from "@/lib/player-words";
import { boardByKey, players, type Player } from "@/lib/players";
import { count, listOf } from "@/lib/words";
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
import { splitBoards, Splits } from "./Splits";
import { Teammates } from "./Teammates";
import { WeekByWeek } from "./WeekByWeek";
import { choicesFor, earlierTeams, weeksOf } from "./weeks";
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

/** The one thing to know, after the player's name: a league lead, or how they compare. */
function finding(player: Player): string {
  const { compare } = pageOf(player);
  const best = answer(player);
  return compare && !/^(leads|shares)/.test(best) ? standsOut(compare) : best;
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
  const { qualified, stats } = player.boards[main]!;
  const side = sideJobs(player);
  // Nobody records where a tackle happened, so defenders have no field and no situations
  const splits = splitBoards(player, page.splits);

  const parts = [
    { href: "#weeks", label: "Week by week" },
    ...(splits.length ? [{ href: "#field", label: "Field" }] : []),
    { href: "#compared", label: "Compared" },
    ...(splits.length ? [{ href: "#situations", label: "Situations" }] : []),
    { href: "#games", label: "Games" },
    { href: "#career", label: "Career" },
    { href: "#teammates", label: "Teammates" },
  ];

  return (
    <div className={styles.page} style={teamLight(colors)}>
      <PlayerBand player={player} hasCards>
        <p className={styles.team}>
          <PageLink href={teamPath(team.slug)}>{team.name}</PageLink>{" "}
          <span>{positionWords(player.position)}</span>
        </p>
        <BandHeading name={player.name} nickname={nicknameOf(player)}>
          {finding(player)}
        </BandHeading>
        <Facts player={player} page={page} />
        {smallSample && <p className="early">{smallSample}</p>}
      </PlayerBand>

      <div className="wrap">
        <section aria-label={`The ${season} season`}>
          <MainNumbers player={player} board={main} colors={colors} />
          {others.map((board) => (
            <OtherNumbers key={board} player={player} board={board} colors={colors} />
          ))}
          <div className={styles.under}>
            <p>
              {season} regular season, {count(player.games, "game")}, through week {throughWeek}.
              {minimum &&
                ` Averages need ${minimumWords(main, minimum)} to be ranked${qualified ? "" : `, and ${splitName(player.name).last} has ${stats[minimum.stat].value}`}.`}{" "}
              Small bars show each game.
              {side.length > 0 && ` Also ${listOf(side)}.`}
            </p>
            <PhotoCredit player={player} />
          </div>
        </section>

        <JumpLinks links={parts} />

        <Section id="weeks" title="Week by week">
          <WeekByWeek
            weeks={weeksOf(player)}
            choices={choicesFor(player)}
            earlier={earlierTeams(player)}
          />
        </Section>

        <Fields player={player} zones={page.zones} />

        <Section id="compared" title={comparedTitle(page.compare)}>
          <Compared player={player} compare={page.compare} />
        </Section>

        {splits.length > 0 && (
          <Section id="situations" title="By situation">
            <Splits boards={splits} splits={page.splits} />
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
    </div>
  );
}
