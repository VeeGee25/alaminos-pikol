import Link from "next/link";
import { PageContainer } from "@/components/layout/Container";
import { buttonClasses } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <PageContainer>
      <div className="mx-auto max-w-md space-y-4 py-16 text-center">
        <p className="text-sm font-semibold text-primary">404</p>
        <h1 className="text-3xl font-bold">Page not found</h1>
        <p className="text-muted">The page you&apos;re looking for doesn&apos;t exist or is no longer available.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/" className={buttonClasses()}>
            Go home
          </Link>
          <Link href="/venues" className={buttonClasses({ variant: "secondary" })}>
            Browse venues
          </Link>
        </div>
      </div>
    </PageContainer>
  );
}
