"use client";

import { useEffect, useEffectEvent, useState } from "react";

const valueOf = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value ?? "";

/**
 * Keeps what was typed before the page's code arrived. React empties a field
 * whose value it holds itself when it takes the page over, so what is there is
 * read first and handed to `keep`, one value for each id, to put back.
 */
export function useTypedEarly(ids: string[], keep: (typed: string[]) => void) {
  const [typed] = useState(() => (typeof document === "undefined" ? [] : ids.map(valueOf)));
  const putBack = useEffectEvent(() => {
    if (typed.some(Boolean)) keep(typed);
  });
  useEffect(() => putBack(), []);
}
