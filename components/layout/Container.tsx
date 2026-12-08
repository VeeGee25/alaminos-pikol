import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/** Centered page-width wrapper. */
export function Container({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6", className)} {...props} />;
}

/** Standard padded container for app pages (everything except the landing page). */
export function PageContainer({ children }: { children: React.ReactNode }) {
  return <Container className="py-6 md:py-10">{children}</Container>;
}
