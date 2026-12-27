"use client";

import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import type { SearchFile } from "@/lib/search";
import { PageLink } from "./PageLink";
import styles from "./Search.module.css";

// The names of all players and teams, and the code that looks through them, stay out of the pages.
// They load when a visitor reaches for the search.

const importResults = () => import("./SearchResults");
const SearchResults = lazy(() =>
  importResults().then(
    (file) => ({ default: file.SearchResults }),
    () => ({ default: NotLoaded }),
  ),
);

let names: Promise<SearchFile | null> | undefined;

/** Asks for the names once. Null when they do not arrive, and then the next opening asks again. */
function loadNames(): Promise<SearchFile | null> {
  names ??= fetch("/search.json")
    .then((answer): Promise<SearchFile> | null => (answer.ok ? answer.json() : null))
    .catch(() => null)
    .then((file) => {
      if (!file) names = undefined;
      return file;
    });
  return names;
}

/** For when the pointer, a finger or the focus is on the button, just before it is pressed. */
function getReady() {
  loadNames();
  importResults().catch(() => {});
}

const LIST = "search-list";
const LABEL = "Search players and teams";
const nothingChanges = () => () => {};

/** Keys belong to a field while someone is typing in it. */
const isField = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input, textarea, select"));

/**
 * The search button in the header, and the panel it opens (D-027). "/" and Ctrl K or Cmd K open it
 * too. Without scripts it is a link to the players page.
 */
export function Search() {
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const pressedOutside = useRef(false);
  /** Set while the panel is open. */
  const [file, setFile] = useState<Promise<SearchFile | null>>();
  const [query, setQuery] = useState("");
  /** The place in the list that Enter opens. −1 is none. */
  const [chosen, setChosen] = useState(-1);
  const hasScripts = useSyncExternalStore(
    nothingChanges,
    () => true,
    () => false,
  );

  function open() {
    if (!panel.current || panel.current.open) return;
    setFile(loadNames());
    panel.current.showModal();
    // Right here and not in an effect: a phone brings up its keyboard only during the tap itself
    field.current?.focus();
  }

  function onClose() {
    setFile(undefined);
    setQuery("");
    setChosen(-1);
    button.current?.focus({ preventScroll: true });
  }

  const onShortcut = useEffectEvent((event: globalThis.KeyboardEvent) => {
    const hasCommand = event.ctrlKey || event.metaKey;
    const isCommandK = hasCommand && !event.altKey && event.key.toLowerCase() === "k";
    const isSlash = event.key === "/" && !hasCommand && !event.altKey && !isField(event.target);
    if (!isCommandK && !isSlash) return;
    event.preventDefault();
    open();
  });

  useEffect(() => {
    document.addEventListener("keydown", onShortcut);
    return () => document.removeEventListener("keydown", onShortcut);
  }, []);

  // A phone's keyboard lies over the page. The panel ends above it, so the last result is in reach
  useEffect(() => {
    const screen = window.visualViewport;
    if (!file || !screen) return;
    const fit = () => panel.current?.style.setProperty("--screen", `${screen.height}px`);
    fit();
    screen.addEventListener("resize", fit);
    return () => screen.removeEventListener("resize", fit);
  }, [file]);

  function onKeyDown(event: KeyboardEvent) {
    const links = [...panel.current!.querySelectorAll<HTMLElement>(`#${LIST} [role=option]`)];
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && links.length) {
      event.preventDefault();
      // Up from the field goes to the last one
      const from = chosen < 0 && step < 0 ? 0 : chosen;
      const next = (from + step + links.length) % links.length;
      setChosen(next);
      links[next].scrollIntoView({ block: "nearest" });
      field.current?.focus();
    } else if (event.key === "Enter" && event.target === field.current) {
      event.preventDefault();
      // Enter can also end a word in a keyboard that suggests characters
      if (!event.nativeEvent.isComposing) links[chosen]?.click();
    }
  }

  /** Closes on a press beside the panel, and when a link in it is followed in this tab. */
  function onClick(event: MouseEvent<HTMLDialogElement>) {
    const isOutside = event.target === event.currentTarget && pressedOutside.current;
    const isFollowed =
      (event.target as Element).closest("a") && !event.ctrlKey && !event.metaKey && !event.shiftKey;
    if (isOutside || isFollowed) event.currentTarget.close();
  }

  const label = (
    <>
      <MagnifyingGlass />
      <span>Search</span>
    </>
  );
  if (!hasScripts) {
    return (
      <PageLink className="search" href="/" aria-label={LABEL}>
        {label}
      </PageLink>
    );
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        className="search"
        aria-label={LABEL}
        aria-haspopup="dialog"
        aria-keyshortcuts="/ Control+K Meta+K"
        onPointerEnter={getReady}
        onFocus={getReady}
        onClick={open}
      >
        {label}
        <kbd aria-hidden="true">/</kbd>
      </button>
      <dialog
        ref={panel}
        className={styles.panel}
        aria-label={LABEL}
        onClose={onClose}
        onClick={onClick}
        onPointerDown={(event) => {
          pressedOutside.current = event.target === event.currentTarget;
        }}
        onKeyDown={onKeyDown}
      >
        <div className={`glass ${styles.sheet}`}>
          <div className={styles.top}>
            <MagnifyingGlass />
            <input
              ref={field}
              type="text"
              role="combobox"
              aria-label={LABEL}
              aria-expanded="true"
              aria-controls={LIST}
              aria-autocomplete="list"
              aria-activedescendant={chosen < 0 ? undefined : `${LIST}-${chosen}`}
              placeholder="Find a player or team"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="go"
              value={query}
              onChange={({ target }) => {
                setQuery(target.value);
                // The best match is on top, ready for Enter
                setChosen(target.value.trim() ? 0 : -1);
                list.current?.scrollTo(0, 0);
              }}
            />
            <button
              type="button"
              className={styles.close}
              aria-label="Close the search (Esc)"
              onClick={() => panel.current?.close()}
            >
              <kbd aria-hidden="true">Esc</kbd>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <div ref={list} className={styles.list}>
            {file && (
              <Suspense fallback={<Waiting />}>
                <SearchResults
                  id={LIST}
                  file={file}
                  query={query}
                  chosen={chosen}
                  onChoose={setChosen}
                  notLoaded={<NotLoaded />}
                />
              </Suspense>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}

function MagnifyingGlass() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.75" />
      <path d="m15.6 15.6 5.4 5.4" />
    </svg>
  );
}

/** Holds the place of the first links for the moment it takes to load them. */
function Waiting() {
  return (
    <div className={styles.waiting} role="status">
      <span className="sr-only">Loading</span>
      {[1, 2, 3, 4].map((n) => (
        <div key={n} />
      ))}
    </div>
  );
}

function NotLoaded() {
  return (
    <p className={styles.notLoaded} role="alert">
      The search did not load. Check your connection, then{" "}
      <button type="button" onClick={() => window.location.reload()}>
        load the page again
      </button>
      .
    </p>
  );
}
