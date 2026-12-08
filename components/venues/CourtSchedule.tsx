import { groupedHours, rateLegend, type StoredRange, type StoredRate } from "@/lib/schedule";

/** Opening hours table; days with the same hours are grouped. */
export function HoursTable({ hours }: { hours: StoredRange[] }) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Opening hours</caption>
      <tbody>
        {groupedHours(hours).map((d) => (
          <tr key={d.days} className="border-b border-border last:border-0">
            <th scope="row" className="py-1.5 pr-4 text-left align-top font-medium whitespace-nowrap">
              {d.days}
            </th>
            <td className={d.label === "Closed" ? "py-1.5 text-muted" : "py-1.5"}>{d.label}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Rate lines: "Mon–Fri · 6 AM–5 PM · ₱200/hr". */
export function RateList({ rates }: { rates: StoredRate[] }) {
  const lines = rateLegend(rates);
  if (lines.length === 0) return <p className="text-sm text-muted">Rates not set.</p>;
  return (
    <ul className="space-y-1.5 text-sm">
      {lines.map((l, i) => (
        <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span>
            <span className="font-medium">{l.days}</span> · {l.range}
            {l.label && <span className="text-muted"> ({l.label})</span>}
          </span>
          <span className="font-semibold">{l.rate}</span>
        </li>
      ))}
    </ul>
  );
}
