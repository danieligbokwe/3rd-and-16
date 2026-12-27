"use client";

import { useEffect, useState } from "react";

/** A long list opens with this many rows. One that is only a little longer is shown whole. */
const FIRST = 100;
const SPARE = 20;
/** A thousand rows at once would freeze a phone, so the rest are drawn a few at a time. */
const STEP = 50;

/**
 * The part of a list that is drawn: the first hundred until a visitor asks for the rest, which then
 * follows step by step. A list in a new order starts again at the top, so sorting stays quick.
 */
export function useLongList<Row>(list: Row[]) {
  const [wantsAll, setWantsAll] = useState(false);
  const [drawn, setDrawn] = useState({ list, rows: FIRST });
  if (drawn.list !== list) setDrawn({ list, rows: FIRST });

  const isShort = list.length <= FIRST + SPARE;
  const isGrowing = wantsAll && !isShort && drawn.rows < list.length;

  useEffect(() => {
    if (!isGrowing) return;
    const frame = requestAnimationFrame(() => setDrawn({ list, rows: drawn.rows + STEP }));
    return () => cancelAnimationFrame(frame);
  }, [isGrowing, list, drawn.rows]);

  function showAll() {
    setWantsAll(true);
    setDrawn({ list, rows: FIRST + STEP });
  }

  return {
    shown: isShort ? list : list.slice(0, drawn.rows),
    /** Whether there is more that nobody has asked for yet. */
    hasMore: !isShort && !wantsAll,
    showAll,
  };
}
