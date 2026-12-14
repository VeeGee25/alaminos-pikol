import type { Metadata } from "next";
import Link from "next/link";
import { InviteOwnerForm } from "@/components/admin/InviteOwnerForm";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Add a court owner · Admin" };

export default function AddOwnerPage() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link href="/admin/applications" className="text-sm font-medium text-primary hover:underline">
        ← Court owners
      </Link>
      <div>
        <h1 className="text-2xl font-bold">Add a court owner</h1>
        <p className="text-muted">
          We email them a link to set their own password. Already registered? Find them under{" "}
          <Link href="/admin/users" className="text-primary hover:underline">
            Users
          </Link>{" "}
          and choose Make owner.
        </p>
      </div>
      <Card>
        <InviteOwnerForm />
      </Card>
    </div>
  );
}
