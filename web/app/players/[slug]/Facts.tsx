import { teamByCode } from "@/lib/data";
import type { pageOf } from "@/lib/player-pages";
import { listOf } from "@/lib/player-words";
import type { Player } from "@/lib/players";
import { birthday, ordinal } from "@/lib/words";
import styles from "./Facts.module.css";

type Props = { player: Player; page: ReturnType<typeof pageOf> };

/** Who the player is, in one row under the band. A fact that is missing is left out. */
export function Facts({ player, page }: Props) {
  const { age, height, weight, college } = player;
  const { draft, born, career, first_season: since } = page;
  const { seasons } = career.total;

  const facts: [term: string, main: string | null, more?: string | false | null][] = [
    ["Age", age !== null ? `${age}` : null, born && `born ${birthday(born)}`],
    [
      "Size",
      height && height.replace(/^(\d+)-(\d+)$/, "$1 ft $2 in"),
      weight !== null && `${weight} lb`,
    ],
    ["College", college && listOf(college.split(/;\s*/))],
    draft
      ? [
          "Drafted",
          `${draft.year}, round ${draft.round}`,
          `pick ${draft.pick}, by the ${teamByCode(draft.team).nickname}`,
        ]
      : ["Drafted", "Undrafted"],
    [
      "In the league",
      seasons === 1 ? "Rookie" : `${ordinal(seasons)} season`,
      seasons > 1 && since !== null && `first in ${since}`,
    ],
  ];

  return (
    <dl className={styles.facts}>
      {facts.map(
        ([term, main, more]) =>
          main && (
            <div key={term}>
              <dt>{term}</dt>
              <dd>
                {main} {more && <span>{more}</span>}
              </dd>
            </div>
          ),
      )}
    </dl>
  );
}
