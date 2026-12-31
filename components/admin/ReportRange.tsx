"use client";

import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { REPORT_PERIODS, type Report } from "@/lib/admin/report";

/** Period and date pickers for the report, applied as they change. */
export function ReportRange({ period, date, from, to }: Pick<Report, "period" | "date" | "from" | "to">) {
  const router = useRouter();

  const apply = (change: Record<string, string>) => {
    const next = { period, date, from, to, ...change };
    const query = new URLSearchParams(
      next.period === "custom"
        ? { period: next.period, from: next.from, to: next.to }
        : { period: next.period, date: next.date },
    );
    router.replace(`/admin/stats?${query}`, { scroll: false });
  };

  const picker = (name: "date" | "from" | "to", label: string, value: string) => (
    <label key={name} className="flex items-center gap-2 text-sm text-muted">
      {label}
      <span className="block w-44">
        <Input
          type="date"
          defaultValue={value}
          className="text-sm text-text"
          // A half-typed year reads as year 2 or 20; wait for a real one.
          onChange={(e) => e.target.value >= "2000" && apply({ [name]: e.target.value })}
        />
      </span>
    </label>
  );

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-44">
        <Select aria-label="Period" value={period} onChange={(e) => apply({ period: e.target.value })}>
          {REPORT_PERIODS.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </Select>
      </div>
      {period === "custom" ? (
        <>
          {picker("from", "From", from)}
          {picker("to", "To", to)}
        </>
      ) : (
        picker("date", `Any date in the ${period}`, date)
      )}
    </div>
  );
}
