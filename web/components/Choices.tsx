import { useEffect, useRef } from "react";
import styles from "./Choices.module.css";

type Props = {
  /** What is being picked, for screen readers. */
  label: string;
  /** Keeps two groups on one page apart. */
  name: string;
  options: { key: string; label: string }[];
  chosen: string;
  onChoose: (key: string) => void;
};

/** A pill with a few choices side by side, one of them on. The arrow keys move between them. */
export function Choices({ label, name, options, chosen, onChoose }: Props) {
  const row = useRef<HTMLFieldSetElement>(null);

  // On a narrow screen the chosen one can lie past the edge of the row, so bring it to the middle
  useEffect(() => {
    const on = row.current!.querySelector("input:checked")!.parentElement!;
    row.current!.scrollLeft = on.offsetLeft + (on.offsetWidth - row.current!.clientWidth) / 2;
  }, [chosen]);

  return (
    <fieldset ref={row} className={styles.choices}>
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label key={option.key}>
          <input
            type="radio"
            className="sr-only"
            name={name}
            checked={option.key === chosen}
            onChange={() => onChoose(option.key)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}
