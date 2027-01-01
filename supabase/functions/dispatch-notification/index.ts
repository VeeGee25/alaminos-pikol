// dispatch-notification: sends one notification row by email and web push.
//
// Called by the notifications_dispatch trigger (pg_net) with
//   POST {"notification_id": "<uuid>"}  and header  x-dispatch-secret.
// Respects the recipient's notification_preferences. Each channel is claimed
// (email_sent_at / push_sent_at) before sending, so a retried call never sends
// twice. Push subscriptions the push service reports as gone are deleted.

import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { emailHtml, emailText } from "./email.ts";

// Keep in sync with APP_NAME in lib/config.ts.
const APP_NAME = "Alaminos Pikol";

const env = (name: string) => Deno.env.get(name)?.trim() || undefined;

const SITE_URL = (env("SITE_URL") ?? "http://localhost:3000").replace(/\/$/, "");
const DISPATCH_SECRET = env("NOTIFY_DISPATCH_SECRET");
const RESEND_API_KEY = env("RESEND_API_KEY");
const EMAIL_FROM = env("EMAIL_FROM") ?? `${APP_NAME} <onboarding@resend.dev>`;
const MAILPIT_URL = env("MAILPIT_URL");
const VAPID_PUBLIC_KEY = env("VAPID_PUBLIC_KEY");
const VAPID_PRIVATE_KEY = env("VAPID_PRIVATE_KEY");
const VAPID_SUBJECT = env("VAPID_SUBJECT") ?? SITE_URL;

const pushReady = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
const emailReady = Boolean(RESEND_API_KEY || MAILPIT_URL);
if (pushReady) webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY!, VAPID_PRIVATE_KEY!);

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

interface NotificationRow {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  email_sent_at: string | null;
  push_sent_at: string | null;
}

/** Events that need the owner within minutes: short TTL, high urgency. */
const URGENT = new Set(["booking_request"]);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Set a *_sent_at column only if it's still empty. True if this call claimed it. */
async function claim(id: string, column: "email_sent_at" | "push_sent_at"): Promise<boolean> {
  const { data, error } = await supabase
    .from("notifications")
    .update({ [column]: new Date().toISOString() })
    .eq("id", id)
    .is(column, null)
    .select("id");
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

async function release(id: string, column: "email_sent_at" | "push_sent_at") {
  await supabase.from("notifications").update({ [column]: null }).eq("id", id);
}

async function sendEmail(to: string, n: NotificationRow, url: string, settingsUrl: string): Promise<string> {
  const subject = `${n.title} · ${APP_NAME}`;
  const cta = n.type === "booking_window_opened" ? "Book now" : undefined;
  const html = emailHtml({ appName: APP_NAME, title: n.title, body: n.body, url, settingsUrl, cta });
  const text = emailText({ appName: APP_NAME, title: n.title, body: n.body, url, settingsUrl, cta });

  if (RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, html, text }),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
    return "resend";
  }
  if (MAILPIT_URL) {
    // Local development: deliver to the Mailpit inbox instead.
    const from = EMAIL_FROM.match(/^(.*)<(.+)>$/);
    const res = await fetch(`${MAILPIT_URL.replace(/\/$/, "")}/api/v1/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        From: from ? { Name: from[1].trim(), Email: from[2].trim() } : { Email: EMAIL_FROM },
        To: [{ Email: to }],
        Subject: subject,
        HTML: html,
        Text: text,
      }),
    });
    if (!res.ok) throw new Error(`Mailpit ${res.status}: ${await res.text()}`);
    return "mailpit";
  }
  throw new Error("No email transport (set RESEND_API_KEY)");
}

async function sendPush(n: NotificationRow, url: string): Promise<{ sent: number; removed: number; failed: number }> {
  const { data: subs, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", n.user_id);
  if (error) throw error;

  const payload = JSON.stringify({ title: n.title, body: n.body, url, tag: n.id, type: n.type });
  const urgent = URGENT.has(n.type);
  let sent = 0;
  let removed = 0;
  let failed = 0;

  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
          TTL: urgent ? 300 : 24 * 3600,
          urgency: urgent ? "high" : "normal",
          timeout: 8000,
        });
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await supabase.from("push_subscriptions").delete().eq("id", s.id);
          removed++;
        } else {
          failed++;
          console.error("push failed", status, (e as Error).message);
        }
      }
    }),
  );
  return { sent, removed, failed };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (!DISPATCH_SECRET || !timingSafeEqual(req.headers.get("x-dispatch-secret") ?? "", DISPATCH_SECRET)) {
    return json({ error: "unauthorized" }, 401);
  }

  let id: unknown;
  try {
    id = (await req.json())?.notification_id;
  } catch {
    return json({ error: "bad request" }, 400);
  }
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "bad request" }, 400);

  const { data: n, error } = await supabase
    .from("notifications")
    .select("id, user_id, type, title, body, link, email_sent_at, push_sent_at")
    .eq("id", id)
    .maybeSingle<NotificationRow>();
  if (error) return json({ error: error.message }, 500);
  if (!n) return json({ error: "not found" }, 404);

  const { data: prefs } = await supabase
    .from("notification_preferences")
    .select("email_enabled, push_enabled")
    .eq("user_id", n.user_id)
    .maybeSingle();
  const emailOn = prefs?.email_enabled ?? true;
  const pushOn = prefs?.push_enabled ?? true;
  // Owners are sent to their dashboard's settings and notification list.
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", n.user_id).maybeSingle();
  const area = profile?.role === "owner" ? "/owner" : "";
  const link = n.link && n.link !== "/notifications" ? n.link : `${area}/notifications`;
  const url = `${SITE_URL}${link}`;
  const result: Record<string, unknown> = { id: n.id };

  // Push first: it's the fast channel the owner's 5-minute window relies on.
  if (!pushOn) result.push = "off";
  else if (!pushReady) result.push = "not configured";
  else if (n.push_sent_at || !(await claim(n.id, "push_sent_at"))) result.push = "already sent";
  else {
    try {
      const r = await sendPush(n, url);
      result.push = r;
      if (r.sent === 0) await release(n.id, "push_sent_at");
    } catch (e) {
      await release(n.id, "push_sent_at");
      result.push = `error: ${(e as Error).message}`;
    }
  }

  if (!emailOn) result.email = "off";
  else if (!emailReady) result.email = "not configured";
  else if (n.email_sent_at || !(await claim(n.id, "email_sent_at"))) result.email = "already sent";
  else {
    try {
      const { data: user, error: userError } = await supabase.auth.admin.getUserById(n.user_id);
      const to = user?.user?.email;
      if (userError || !to) throw new Error("recipient has no email");
      // Owners who haven't claimed their account yet (lib/claims/placeholder.ts).
      result.email = to.endsWith("@pending.invalid") ? "no address" : await sendEmail(to, n, url, `${SITE_URL}${area}/settings`);
    } catch (e) {
      await release(n.id, "email_sent_at");
      result.email = `error: ${(e as Error).message}`;
      console.error("email failed", (e as Error).message);
    }
  }

  return json(result);
});
