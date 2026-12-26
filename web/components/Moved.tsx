import styles from "./Moved.module.css";

/** An arrow and the places gained or lost since last week. Nothing when a team has not moved. */
export function Moved({ places }: { places: number | null }) {
  if (!places) return null;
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
