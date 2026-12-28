import { PageLink } from "@/components/PageLink";
import { openView, searchFor, type View } from "./address";
import { Chevron } from "./Chevron";
import styles from "./ViewPicker.module.css";
import { weeksOf, type Schedule } from "./schedule";
import { shortWeekName, weekName } from "./words";

/** What is next, the latest results, any week or any team. */
export function ViewPicker({ schedule, view }: { schedule: Schedule; view: View }) {
  const weeks = weeksOf(schedule.games);
  const teams = Object.values(schedule.teams).sort((a, b) => a.name.localeCompare(b.name));
  const week = view.name === "week" ? view.week : null;
  const picked = weeks.find((game) => game.week === week);
  const team = view.name === "team" ? view.team : null;
  return (
    <nav className={`wrap ${styles.views}`} aria-label="Games">
      <div className="pills">
        <ViewLink to={{ name: "next" }} isCurrent={view.name === "next"}>
          Next up
        </ViewLink>
        <ViewLink to={{ name: "results" }} isCurrent={view.name === "results"}>
          Results
        </ViewLink>
        <Picker
          label="Pick a week"
          shown={picked ? shortWeekName(picked) : "Any week"}
          value={week === null ? "" : String(week)}
          options={weeks.map((game) => [String(game.week), weekName(game)])}
          onPick={(value) =>
            openView({ name: "week", week: Number(value) }, { replace: week !== null })
          }
        />
        <Picker
          label="Find my team"
          shown={team === null ? "Find my team" : schedule.teams[team].nickname}
          value={team ?? ""}
          options={teams.map((one) => [one.team, one.name])}
          onPick={(value) => openView({ name: "team", team: value }, { replace: team !== null })}
        />
      </div>
    </nav>
  );
}

type ViewLinkProps = { to: View; isCurrent?: boolean; children: React.ReactNode };

/** A link to another view. It works like any link, but does not fetch the page again. */
export function ViewLink({ to, isCurrent, children }: ViewLinkProps) {
  return (
    <PageLink
      href={`/games/${searchFor(to)}`}
      aria-current={isCurrent ? "page" : undefined}
      onNavigate={(event) => {
        event.preventDefault();
        openView(to);
      }}
    >
      {children}
    </PageLink>
  );
}

type PickerProps = {
  label: string;
  /** What the menu reads while it is closed. */
  shown: string;
  value: string;
  options: [value: string, text: string][];
  onPick: (value: string) => void;
};

/** A menu that looks like its neighbors. The real select lies on top of it, unseen. */
function Picker({ label, shown, value, options, onPick }: PickerProps) {
  return (
    <span className={styles.picker} data-current={value !== ""}>
      {shown}
      <Chevron to="down" />
      <select aria-label={label} value={value} onChange={(event) => onPick(event.target.value)}>
        <option value="" disabled>
          {label}
        </option>
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </span>
  );
}
