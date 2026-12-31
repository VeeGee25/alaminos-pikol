import { PageContainer } from "@/components/layout/Container";

export default function GroupLayout({ children }: { children: React.ReactNode }) {
  return (
    <PageContainer>
      <div data-task-page="">{children}</div>
    </PageContainer>
  );
}
