import { Icon } from "@/components/layout/Icon";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { buttonClasses } from "@/components/ui/Button";

/** "6:00 PM" style label for a whole hour (0–23). */
function hour12(hour: number) {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:00 ${hour < 12 ? "AM" : "PM"}`;
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const DURATIONS = [1, 2, 3, 4, 5, 6];

/**
 * Home search: date + start hour + duration. Submits as a plain GET to /search
 * (?date=YYYY-MM-DD&start=18&hours=1), which Phase 4 reads.
 */
export function HeroSearch() {
  return (
    <form
      action="/search"
      method="get"
      aria-label="Find a court"
      className="grid gap-3 rounded-card border border-border bg-surface p-4 shadow-lg shadow-primary/5 sm:grid-cols-[minmax(9.5rem,1.3fr)_minmax(6.75rem,1fr)_minmax(5.75rem,0.9fr)_auto] sm:items-end"
    >
      <div>
        <Label htmlFor="search-date" className="text-xs">
          Date
        </Label>
        <Input id="search-date" name="date" type="date" required className="text-sm" />
      </div>
      <div>
        <Label htmlFor="search-start" className="text-xs">
          Start time
        </Label>
        <Select id="search-start" name="start" defaultValue="18">
          {HOURS.map((h) => (
            <option key={h} value={h}>
              {hour12(h)}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="search-hours" className="text-xs">
          How long
        </Label>
        <Select id="search-hours" name="hours" defaultValue="1">
          {DURATIONS.map((n) => (
            <option key={n} value={n}>
              {n} {n === 1 ? "hour" : "hours"}
            </option>
          ))}
        </Select>
      </div>
      <button type="submit" className={buttonClasses({ className: "min-h-11 whitespace-nowrap" })}>
        <Icon name="search" className="h-4 w-4" />
        Find courts
      </button>
    </form>
  );
}
