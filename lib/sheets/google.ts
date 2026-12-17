import "server-only";

/** A minimal Google Sheets API client signed in as the app's service account. */
import { createSign } from "node:crypto";
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import type { Cell } from "./parse";
import { SheetError } from "./setup";

export interface SheetsClient {
  tabs(spreadsheetId: string): Promise<Array<{ sheetId: number; title: string }>>;
  /** `formatted` returns the text as displayed (for reading by a person or model) instead of raw numbers. */
  read(spreadsheetId: string, range: string, formatted?: boolean): Promise<Cell[][]>;
  write(spreadsheetId: string, data: Array<{ range: string; values: Cell[][] }>): Promise<void>;
  batchUpdate(spreadsheetId: string, requests: object[]): Promise<void>;
  addSheet(spreadsheetId: string, title: string): Promise<{ sheetId: number }>;
  /** Asks Google Drive to call `address` when the file changes. */
  watch(
    spreadsheetId: string,
    channel: { id: string; token: string; address: string; expiresAt: number },
  ): Promise<{ resourceId: string; expiresAt: number }>;
  stopWatch(channel: { id: string; resourceId: string }): Promise<void>;
}

const keySchema = z.object({ client_email: z.email(), private_key: z.string().min(1) });

/** The service account's JSON key, pasted as is or base64-encoded. Null when not set up. */
export function serviceAccount(): z.infer<typeof keySchema> | null {
  const raw = serverEnv().GOOGLE_SERVICE_ACCOUNT_KEY;
  if (!raw) return null;
  try {
    const json = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    return keySchema.parse(JSON.parse(json));
  } catch {
    console.error("GOOGLE_SERVICE_ACCOUNT_KEY is not a service account JSON key.");
    return null;
  }
}

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://sheets.googleapis.com/v4/spreadsheets";

let cached: { token: string; expires: number; email: string } | null = null;

async function accessToken(key: z.infer<typeof keySchema>): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.email === key.client_email && cached.expires > now + 60) return cached.token;

  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${part({ alg: "RS256", typ: "JWT" })}.${part({
    iss: key.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.metadata.readonly",
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key.private_key, "base64url");

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Google sign-in failed: ${res.status} ${await res.text()}`);
  const body = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: body.access_token, expires: now + body.expires_in, email: key.client_email };
  return body.access_token;
}

/** Null when the service account isn't configured. */
export function createSheetsClient(): SheetsClient | null {
  const key = serviceAccount();
  if (!key) return null;

  async function call<T>(path: string, body?: object): Promise<T> {
    const res = await fetch(`${API}/${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${await accessToken(key!)}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 403 || res.status === 404) {
      throw new SheetError(`We can't open that sheet. Share it with ${key!.client_email} as an editor.`);
    }
    if (res.status === 429) throw new SheetError("Google is busy right now. Wait a minute and try again.");
    if (!res.ok) throw new Error(`Google Sheets ${res.status}: ${await res.text()}`);
    return (await res.json()) as T;
  }

  return {
    async tabs(id) {
      const body = await call<{ sheets: Array<{ properties: { sheetId: number; title: string } }> }>(
        `${id}?fields=sheets.properties(sheetId,title)`,
      );
      return body.sheets.map((s) => s.properties);
    },
    async read(id, range, formatted) {
      // Raw numbers for dates and times, so the sheet's locale doesn't matter.
      const query = formatted
        ? "valueRenderOption=FORMATTED_VALUE"
        : "valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER";
      const body = await call<{ values?: Cell[][] }>(`${id}/values/${encodeURIComponent(range)}?${query}`);
      return body.values ?? [];
    },
    async write(id, data) {
      // RAW: a name starting with "=" stays text and is never run as a formula.
      await call(`${id}/values:batchUpdate`, { valueInputOption: "RAW", data });
    },
    async batchUpdate(id, requests) {
      await call(`${id}:batchUpdate`, { requests });
    },
    async watch(id, channel) {
      // Drive's own API; it needs the Drive API enabled on the Google project.
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${id}/watch?supportsAllDrives=true`, {
        method: "POST",
        headers: { Authorization: `Bearer ${await accessToken(key!)}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          id: channel.id,
          type: "web_hook",
          address: channel.address,
          token: channel.token,
          expiration: String(channel.expiresAt),
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) throw new Error(`Drive watch ${res.status}: ${await res.text()}`);
      const body = (await res.json()) as { resourceId: string; expiration?: string };
      return { resourceId: body.resourceId, expiresAt: Number(body.expiration ?? channel.expiresAt) };
    },
    async stopWatch(channel) {
      await fetch("https://www.googleapis.com/drive/v3/channels/stop", {
        method: "POST",
        headers: { Authorization: `Bearer ${await accessToken(key!)}`, "Content-Type": "application/json" },
        body: JSON.stringify(channel),
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      }).catch(() => undefined);
    },
    async addSheet(id, title) {
      const body = await call<{ replies: Array<{ addSheet: { properties: { sheetId: number } } }> }>(`${id}:batchUpdate`, {
        requests: [{ addSheet: { properties: { title } } }],
      });
      return { sheetId: body.replies[0].addSheet.properties.sheetId };
    },
  };
}
