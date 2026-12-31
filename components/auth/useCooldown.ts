"use client";

import { useEffect, useState } from "react";

const WAIT_SECONDS = 60;

/** Seconds until an email may be asked for again; each new `answer` with a message restarts it. */
export function useCooldown(answer: { message?: string }, startWaiting = false) {
  const [wait, setWait] = useState(startWaiting ? WAIT_SECONDS : 0);
  const [seen, setSeen] = useState(answer);

  if (seen !== answer) {
    setSeen(answer);
    if (answer.message) setWait(WAIT_SECONDS);
  }

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  return wait;
}
