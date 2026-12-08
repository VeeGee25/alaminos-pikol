import { Suspense } from "react";
import { PageSkeleton, RoleGate } from "@/components/auth/RoleGate";
import { OwnerNav } from "@/components/owner/OwnerNav";

/** Every /owner page except /owner/apply requires the owner (or admin) role. */
export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <OwnerNav />
      <Suspense fallback={<PageSkeleton />}>
        <RoleGate role="owner" next="/owner">
          {children}
        </RoleGate>
      </Suspense>
    </>
  );
}
