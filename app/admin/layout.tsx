import { Suspense } from "react";
import { PageContainer } from "@/components/layout/Container";
import { PageSkeleton, RoleGate } from "@/components/auth/RoleGate";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <PageContainer>
      <Suspense fallback={<PageSkeleton />}>
        <RoleGate role="admin" next="/admin">
          {children}
        </RoleGate>
      </Suspense>
    </PageContainer>
  );
}
