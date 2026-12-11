"use client";

import { useEffect } from "react";

/**
 * Registers /sw.js for every visitor (not only those who turn on push), so the
 * installed app shows the offline page instead of a browser error. Same
 * options as the push code, so both share one registration.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
        // Not fatal: the site works without it, just without the offline page.
      });
    };
    if (document.readyState === "complete") register();
    else {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, []);
  return null;
}
