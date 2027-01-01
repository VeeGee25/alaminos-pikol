"use client";

import { useEffect } from "react";

/** Streamed content arrives after the browser has given up on the #anchor: go there now. */
export function ScrollToHash() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);
  return null;
}
