import { cn } from "@/lib/cn";

function initials(name: string | null | undefined) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

/** User avatar: image when available, otherwise initials. */
export function Avatar({
  src,
  name,
  size = "md",
  className,
}: {
  src?: string | null;
  name?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dims = { sm: "h-8 w-8 text-xs", md: "h-10 w-10 text-sm", lg: "h-20 w-20 text-xl" }[size];
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- avatars come from arbitrary OAuth/storage hosts
    return <img src={src} alt="" className={cn("rounded-full border border-border object-cover", dims, className)} referrerPolicy="no-referrer" />;
  }
  return (
    <span aria-hidden="true" className={cn("inline-flex items-center justify-center rounded-full bg-primary-light font-semibold text-primary", dims, className)}>
      {initials(name)}
    </span>
  );
}
