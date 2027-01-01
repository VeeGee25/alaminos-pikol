import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type NotificationRow = Database["public"]["Tables"]["notifications"]["Row"];
export type NotificationPreferences = Pick<
  Database["public"]["Tables"]["notification_preferences"]["Row"],
  "email_enabled" | "push_enabled"
>;

export async function getUnreadCount(userId: string): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);
  if (error) return 0;
  return count ?? 0;
}

/** Latest notifications, newest first. */
export async function getNotifications(userId: string, limit = 50): Promise<NotificationRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
}

/** Null when they couldn't be read: showing a guess would let the next flip save it. */
export async function getNotificationPreferences(userId: string): Promise<NotificationPreferences | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notification_preferences")
    .select("email_enabled, push_enabled")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return null;
  return data ?? { email_enabled: true, push_enabled: true };
}

export type NotificationBooking = Pick<
  Database["public"]["Tables"]["bookings"]["Row"],
  "id" | "status" | "payment_status"
>;

/** Where the bookings behind these notifications stand now. */
export async function getNotificationBookings(ids: string[]): Promise<Map<string, NotificationBooking>> {
  if (ids.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.from("bookings").select("id, status, payment_status").in("id", ids);
  // Extra detail only: the list still works without it.
  if (error) return new Map();
  return new Map(data.map((b) => [b.id, b]));
}
