import { cn } from "@/lib/cn";

/** App mark from public/logo. Decorative: the app name is written next to it. */
export function LogoMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small SVG needs no optimizing
    <img src="/logo/alaminos-pikol-icon-dark.svg" alt="" width={32} height={32} className={cn("h-8 w-8", className)} />
  );
}
