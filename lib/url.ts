/** An in-app path with query values set, or removed when null. */
export function withParams(path: string, params: Record<string, string | null>): string {
  const url = new URL(path, "http://app.invalid");
  for (const [key, value] of Object.entries(params)) {
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  return `${url.pathname}${url.search}${url.hash}`;
}
