import type { Metadata } from "next";
import { NewVenueForm } from "@/components/owner/NewVenueForm";
import { PageHeader } from "@/components/owner/PageHeader";
import { EditorSection } from "@/components/owner/EditorSection";

export const metadata: Metadata = { title: "Add a venue" };

export default function NewVenuePage() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title="Add a venue" back={{ href: "/owner/venues", label: "Venues" }} />
      <EditorSection id="new-venue" icon="store" title="Venue details">
        <NewVenueForm />
      </EditorSection>
    </div>
  );
}
