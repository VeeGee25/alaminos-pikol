import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { buttonClasses } from "@/components/ui/Button";

export const metadata: Metadata = { title: "My bookings" };

export default function BookingsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">My bookings</h1>
      <Card className="space-y-3 text-center">
        <p className="font-medium">You have no bookings yet.</p>
        <p className="text-sm text-muted">Court booking arrives in a later update.</p>
        <Link href="/" className={buttonClasses({ variant: "secondary" })}>
          Back to home
        </Link>
      </Card>
    </div>
  );
}
