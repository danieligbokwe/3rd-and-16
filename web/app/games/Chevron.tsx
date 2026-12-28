import styles from "./ViewPicker.module.css";

const PATHS = { down: "M2 4l4 4 4-4", left: "M8 2L4 6l4 4", right: "M4 2l4 4-4 4" };

export function Chevron({ to }: { to: keyof typeof PATHS }) {
  return (
    <svg className={styles.chevron} viewBox="0 0 12 12" aria-hidden="true">
      <path d={PATHS[to]} />
    </svg>
  );
}
