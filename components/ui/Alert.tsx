import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "info" | "success" | "warning" | "error";

const tones: Record<Tone, { box: string; icon: string; label: string }> = {
  info: { box: "bg-primary-light text-text border-primary/20", icon: "ℹ", label: "Info" },
  success: { box: "bg-success-soft text-success border-success/20", icon: "✓", label: "Success" },
  warning: { box: "bg-pending-soft text-pending border-pending/20", icon: "!", label: "Warning" },
  error: { box: "bg-error-soft text-error border-error/20", icon: "✕", label: "Error" },
};

/** Inline message box. Uses an icon + text label, not color alone. */
export function Alert({ tone = "info", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  const t = tones[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex gap-3 rounded-xl border px-4 py-3 text-sm", t.box, className)}>
      <span aria-hidden="true" className="font-bold">{t.icon}</span>
      <span className="sr-only">{t.label}:</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
