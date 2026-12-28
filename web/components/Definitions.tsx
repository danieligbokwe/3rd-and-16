import styles from "./Definitions.module.css";

export type Definition = { id: string; term: string; meaning: string };

/** What each number on the page means, in plain words. */
export function Definitions({ items, closing }: { items: Definition[]; closing: string }) {
  return (
    <section className={styles.section} id="numbers" aria-labelledby="numbers-title">
      <h2 id="numbers-title">What the numbers mean</h2>
      <div className="card">
        <dl>
          {items.map(({ id, term, meaning }) => (
            <div key={id} id={id}>
              <dt>{term}</dt>
              <dd>{meaning}</dd>
            </div>
          ))}
        </dl>
        <p>{closing}</p>
      </div>
    </section>
  );
}

/** Links from a list of terms to their meanings further down the page. */
export function DefinitionLinks({ items }: { items: Definition[] }) {
  return (
    <p className={styles.links}>
      What it means:{" "}
      {items.map(({ id, term }, i) => (
        <span key={id}>
          {i > 0 && ", "}
          <a href={`#${id}`}>{term.toLowerCase()}</a>
        </span>
      ))}
    </p>
  );
}
