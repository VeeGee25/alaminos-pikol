/** How far the server's clock is ahead of this device's, in milliseconds. */
let offset = 0;

export function setServerNow(serverNow: number) {
  const diff = serverNow - Date.now();
  // Small differences are mostly network time; only correct a clock that is really off.
  offset = Math.abs(diff) > 5000 ? diff : 0;
}

export function serverClockOffset(): number {
  return offset;
}
