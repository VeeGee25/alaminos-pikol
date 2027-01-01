/** What was typed into "new venue", kept on this device until the venue is created. */
export type VenueDraft = Record<string, string>;

const key = (audience: string) => `pikol:new-venue-draft:${audience}`;

export function readDraft(audience: string): VenueDraft | null {
  try {
    const raw = localStorage.getItem(key(audience));
    return raw ? (JSON.parse(raw) as VenueDraft) : null;
  } catch {
    return null;
  }
}

export function saveDraft(audience: string, form: HTMLFormElement) {
  const entries = [...new FormData(form)].filter(
    (e): e is [string, string] => typeof e[1] === "string" && e[1] !== "" && !e[0].startsWith("$"),
  );
  // The owner picker alone isn't something typed.
  if (entries.every(([name]) => name === "owner_id")) return clearDraft(audience);
  try {
    localStorage.setItem(key(audience), JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Storage blocked or full: the form still works, it just isn't kept.
  }
}

export function clearDraft(audience: string) {
  try {
    localStorage.removeItem(key(audience));
  } catch {
    // Nothing to clear if storage is blocked.
  }
}
