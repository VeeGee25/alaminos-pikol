/** What "Add to Home Screen" takes in the browser the visitor is using. */

/**
 *   ios      iPhone / iPad: only from the Share menu
 *   android  from the browser menu, or with one tap when the browser offers it
 *   in-app   a browser inside another app (Facebook, Messenger…), which can't install
 */
export type InstallPlatform = "ios" | "android" | "in-app";

/** Null on computers, where there's no Home Screen to add to. */
export function installPlatform(userAgent: string, maxTouchPoints: number): InstallPlatform | null {
  // iPadOS calls itself a Mac; only the touch screen gives it away.
  const ios = /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (!ios && !/Android/.test(userAgent)) return null;
  if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly|; wv\)/.test(userAgent)) return "in-app";
  return ios ? "ios" : "android";
}
