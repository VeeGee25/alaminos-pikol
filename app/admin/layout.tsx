import { Suspense } from "react";
import { AdminNav } from "@/components/admin/AdminNav";
import { PageContainer } from "@/components/layout/Container";
import { PageSkeleton, RoleGate } from "@/components/auth/RoleGate";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <PageContainer>
      <AdminNav />
      <Suspense fallback={<PageSkeleton />}>
        <RoleGate role="admin" next="/admin">
          {children}
        </RoleGate>
      </Suspense>
    </PageContainer>
  );
}
