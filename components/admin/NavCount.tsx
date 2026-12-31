import { getAdminAttention } from "@/lib/admin/attention";

/** The count beside a menu link; nothing when there's nothing waiting. */
export async function NavCount({ of }: { of: "applications" | "problems" }) {
  const count = (await getAdminAttention())[of];
  if (!count) return null;
  return (
    <span className="inline-block min-w-5 rounded-full bg-error px-1 text-center text-xs font-bold leading-5 text-on-primary">
      {count}
      <span className="sr-only"> waiting</span>
    </span>
  );
}
