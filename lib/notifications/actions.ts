"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/auth/actions";
import { getSessionProfile } from "@/lib/auth/guards";
import { emailNotificationsEnabled } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/validators/auth";

async function requireSession(next: string) {
  const session = await getSessionProfile();
  if (!session) redirect(`/login?next=${encodeURIComponent(next)}`);
  return session;
}

/** "/owner" when the person is working in the owner dashboard. */
function areaOf(fd: FormData): "" | "/owner" {
  return fd.get("base") === "/owner" ? "/owner" : "";
}

/** Mark one notification read and go to its link. */
export async function openNotification(fd: FormData): Promise<void> {
  const home = `${areaOf(fd)}/notifications`;
  const session = await requireSession(home);
  const id = z.guid().safeParse(String(fd.get("id") ?? ""));
  if (!id.success) redirect(home);

  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("link, read_at")
    .eq("id", id.data)
    .eq("user_id", session.userId)
    .maybeSingle();
  if (data && !data.read_at) {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id.data);
  }
  // "/notifications" (the test) means the list in whichever area you are in.
  redirect(data?.link && data.link !== "/notifications" ? safeNextPath(data.link) : home);
}

/** Mark one notification read without leaving the list. */
export async function markNotificationRead(id: string, base: "" | "/owner" = ""): Promise<FormState> {
  const session = await requireSession(base === "/owner" ? "/owner/notifications" : "/notifications");
  const parsed = z.guid().safeParse(id);
  if (!parsed.success) return { error: "Notification not found." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", parsed.data)
    .eq("user_id", session.userId);
  if (error) return { error: "Couldn't mark it as read. Please try again." };
  refresh();
  return {};
}

/** Marks everything unread as read, and says which ones so it can be undone. */
export async function markAllNotificationsRead(
  base: "" | "/owner" = "",
): Promise<FormState & { ids?: string[] }> {
  const session = await requireSession(base === "/owner" ? "/owner/notifications" : "/notifications");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", session.userId)
    .is("read_at", null)
    .select("id");
  if (error) return { error: "Couldn't mark them as read. Please try again." };
  refresh();
  return { ids: data.map((n) => n.id) };
}

export async function markNotificationsUnread(ids: string[], base: "" | "/owner" = ""): Promise<FormState> {
  const session = await requireSession(base === "/owner" ? "/owner/notifications" : "/notifications");
  const parsed = z.array(z.guid()).max(1000).safeParse(ids);
  if (!parsed.success) return { error: "Couldn't undo that." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: null })
    .eq("user_id", session.userId)
    .in("id", parsed.data);
  if (error) return { error: "Couldn't undo that. Please try again." };
  refresh();
  return {};
}

export async function updateNotificationPreferences(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(`${areaOf(fd)}/settings`);
  const supabase = await createClient();
  const { error } = await supabase
    .from("notification_preferences")
    .update({ email_enabled: fd.get("email_enabled") === "on", push_enabled: fd.get("push_enabled") === "on" })
    .eq("user_id", session.userId);
  if (error) return { error: "Could not save your settings. Please try again." };
  refresh();
  return { message: "Notification settings saved." };
}

const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  p256dh: z.string().min(1).max(200),
  auth: z.string().min(1).max(100),
  userAgent: z.string().max(300).optional(),
});

/** Save this browser's push subscription for the signed-in user. */
export async function savePushSubscription(input: z.input<typeof subscriptionSchema>): Promise<{ error?: string }> {
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { error: "This browser sent an invalid push subscription." };
  const session = await getSessionProfile();
  if (!session) return { error: "Log in to turn on notifications." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: parsed.data.endpoint,
    p_p256dh: parsed.data.p256dh,
    p_auth: parsed.data.auth,
    p_user_agent: parsed.data.userAgent,
  });
  if (error) return { error: "Could not turn on push notifications. Please try again." };
  return {};
}

export async function removePushSubscription(endpoint: string): Promise<{ error?: string }> {
  const session = await getSessionProfile();
  if (!session) return {};
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", session.userId);
  if (error) return { error: "Could not turn off push notifications. Please try again." };
  return {};
}

/** Send the caller a test notification (in-app, email and push per their settings). */
export async function sendTestNotification(): Promise<{ error?: string; message?: string }> {
  const session = await getSessionProfile();
  if (!session) return { error: "Log in first." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_test_notification");
  if (error) {
    return { error: error.code === "P0001" ? error.message : "Could not send a test. Please try again." };
  }
  // Say where it is actually going, so silence on a channel means something.
  const [{ data: prefs }, { count: devices }] = await Promise.all([
    supabase.from("notification_preferences").select("email_enabled, push_enabled").eq("user_id", session.userId).maybeSingle(),
    supabase.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", session.userId),
  ]);
  const channels = ["your notifications"];
  if (emailNotificationsEnabled && (prefs?.email_enabled ?? true)) channels.push("your email");
  if ((prefs?.push_enabled ?? true) && devices) channels.push(devices === 1 ? "1 device" : `${devices} devices`);
  const where = new Intl.ListFormat("en").format(channels);
  return {
    message:
      channels.length === 1
        ? "Test sent to your notifications only. Turn on email or push to be reached outside the app."
        : `Test sent to ${where}.`,
  };
}
