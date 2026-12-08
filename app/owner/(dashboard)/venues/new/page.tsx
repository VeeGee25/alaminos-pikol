import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { NewVenueForm } from "@/components/owner/NewVenueForm";

export const metadata: Metadata = { title: "Add a venue" };

export default function NewVenuePage() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link href="/owner/venues" className="text-sm font-medium text-primary hover:underline">
        ← Venues
      </Link>
      <h1 className="text-2xl font-bold">Add a venue</h1>
      <Card>
        <NewVenueForm />
      </Card>
    </div>
  );
}
