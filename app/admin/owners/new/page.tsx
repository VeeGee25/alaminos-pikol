import type { Metadata } from "next";
import Link from "next/link";
import { InviteOwnerForm } from "@/components/admin/InviteOwnerForm";
import { PageHeader } from "@/components/owner/PageHeader";
import { EditorSection } from "@/components/owner/EditorSection";

export const metadata: Metadata = { title: "Add a court owner · Admin" };

export default function AddOwnerPage() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader
        title="Add a court owner"
        back={{ href: "/admin/applications", label: "Court owners" }}
        description={
          <>
            They set their own password, from an email or a claim link. Already registered? Find them under{" "}
            <Link href="/admin/users" className="text-primary hover:underline">
              Users
            </Link>
            , open View details and set Role to Owner.
          </>
        }
      />
      <EditorSection id="invite" icon="mail" title="Owner details">
        <InviteOwnerForm />
      </EditorSection>
    </div>
  );
}
