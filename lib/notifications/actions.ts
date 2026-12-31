"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/auth/actions";
import { getSessionProfile } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/validators/auth";

async function requireSession(next: string) {
  const session = await getSessionProfile();
  if (!session) redirect(`/login?next=${encodeURIComponent(next)}`);
  return session;
}

/** Mark one notification read and go to its link. */
export async function openNotification(fd: FormData): Promise<void> {
  const session = await requireSession("/notifications");
  const id = z.guid().safeParse(String(fd.get("id") ?? ""));
  if (!id.success) redirect("/notifications");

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
  redirect(data?.link ? safeNextPath(data.link) : "/notifications");
}

export async function markAllNotificationsRead(): Promise<FormState> {
  const session = await requireSession("/notifications");
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", session.userId)
    .is("read_at", null);
  if (error) return { error: "Couldn't mark them as read. Please try again." };
  refresh();
  return {};
}

export async function updateNotificationPreferences(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession("/settings");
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
  return { message: "Test sent. It should arrive within a few seconds." };
}
