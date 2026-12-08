import type { Metadata } from "next";
import { ComingSoon } from "@/components/ui/ComingSoon";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return <ComingSoon title="Notifications">Booking updates and reminders will show up here.</ComingSoon>;
}
