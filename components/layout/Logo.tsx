import { cn } from "@/lib/cn";

/** Pickleball mark: lime ball with holes, green ring. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("h-8 w-8", className)}>
      <circle cx="16" cy="16" r="14.5" className="fill-accent stroke-primary" strokeWidth="2" />
      <g className="fill-primary">
        <circle cx="16" cy="9" r="1.8" />
        <circle cx="10" cy="13" r="1.8" />
        <circle cx="22" cy="13" r="1.8" />
        <circle cx="12.5" cy="20" r="1.8" />
        <circle cx="19.5" cy="20" r="1.8" />
        <circle cx="16" cy="15.5" r="1.5" />
        <circle cx="16" cy="24.5" r="1.5" />
      </g>
    </svg>
  );
}
