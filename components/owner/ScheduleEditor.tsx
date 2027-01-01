"use client";

import { useMemo, useState, useTransition } from "react";
import { saveVenueSchedule } from "@/lib/owner/actions";
import {
  ALL_DAYS,
  WEEKDAY_LONG,
  WEEKDAY_ORDER,
  WEEKDAY_SHORT,
  describeGaps,
  expandRates,
  fromStoredHours,
  groupRates,
  hour12,
  newRuleKey,
  pricingGaps,
  toStoredHours,
  validateRules,
  validateWeek,
  type RateRule,
  type StoredRange,
  type StoredRate,
  type UiRange,
  type WeekHours,
} from "@/lib/schedule";
import { cn } from "@/lib/cn";
import { reachServer } from "@/lib/reach-server";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { WeekTimeline } from "@/components/venues/WeekTimeline";

const HOURS = Array.from({ length: 24 }, (_, i) => i);

function endLabel(end: number): string {
  if (end === 24) return "Midnight";
  return end > 24 ? `${hour12(end)} next day` : hour12(end);
}

/** Every day open with the same hours, so one row can edit them all. */
function sameEveryDay(week: WeekHours): boolean {
  const first = JSON.stringify(week[0]);
  return week[0].length > 0 && week.every((ranges) => JSON.stringify(ranges) === first);
}

const selectCls =
  "min-h-11 rounded-xl border border-border bg-surface px-2 text-sm text-text disabled:opacity-60";

function HourSelect({
  value,
  onChange,
  options,
  label,
  format,
}: {
  value: number;
  onChange: (n: number) => void;
  options: number[];
  label: string;
  format: (n: number) => string;
}) {
  return (
    <select aria-label={label} className={cn(selectCls, "min-w-0 flex-1 sm:flex-none")} value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {options.map((h) => (
        <option key={h} value={h}>
          {format(h)}
        </option>
      ))}
    </select>
  );
}

// ---------------------------------------------------------------------------
// Hours
// ---------------------------------------------------------------------------

function DayHours({
  day,
  ranges,
  onChange,
  onCopyToAll,
  lastRanges,
}: {
  /** Null: one row standing for all seven days. */
  day: number | null;
  ranges: UiRange[];
  onChange: (r: UiRange[]) => void;
  onCopyToAll?: () => void;
  /** The hours the day had before it was switched off. */
  lastRanges?: UiRange[];
}) {
  const [more, setMore] = useState(false);
  const is24 = ranges.length === 1 && ranges[0].start === 0 && ranges[0].end === 24;
  const name = day === null ? "Every day" : WEEKDAY_LONG[day];

  function update(i: number, patch: Partial<UiRange>) {
    onChange(
      ranges.map((r, j) => {
        if (j !== i) return r;
        const next = { ...r, ...patch };
        if (patch.start !== undefined && next.end <= next.start) next.end = Math.min(next.start + 1, 47);
        if (next.end - next.start > 24) next.end = next.start + 24;
        return next;
      }),
    );
  }

  function addRange() {
    const last = ranges[ranges.length - 1];
    const start = last ? Math.min(last.end % 24, 22) : 6;
    onChange([...ranges, { start, end: start + 2 }]);
  }

  const closed = ranges.length === 0;

  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-3 py-2 sm:flex sm:flex-wrap">
      {day === null ? (
        <p className="flex min-h-11 items-center font-semibold sm:w-36">{name}</p>
      ) : (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold sm:w-36">
          <input
            type="checkbox"
            className="h-5 w-5 accent-primary"
            checked={!closed}
            aria-label={`${name} open`}
            onChange={(e) => onChange(e.target.checked ? (lastRanges ?? [{ start: 6, end: 22 }]) : [])}
          />
          {name}
        </label>
      )}
      <Button
        variant="ghost"
        className="px-3 text-xs sm:order-last"
        aria-label={`More options for ${name}`}
        aria-expanded={more}
        onClick={() => setMore((m) => !m)}
      >
        {more ? "Less" : "More"}
      </Button>
      {closed ? (
        <p className="col-span-2 text-sm text-muted sm:flex-1">Closed</p>
      ) : (
        <ul className="col-span-2 min-w-0 space-y-2 sm:flex-1">
          {ranges.map((r, i) => (
            <li key={i} className="flex items-center gap-2">
              <HourSelect
                label={`${name} range ${i + 1} opens`}
                value={r.start}
                options={HOURS}
                format={hour12}
                onChange={(start) => update(i, { start })}
              />
              <span className="text-sm text-muted">–</span>
              <HourSelect
                label={`${name} range ${i + 1} closes`}
                value={r.end}
                options={Array.from({ length: 24 }, (_, k) => r.start + 1 + k)}
                format={endLabel}
                onChange={(end) => update(i, { end })}
              />
              {ranges.length > 1 && (
                <Button
                  variant="ghost-danger"
                  className="min-w-11 px-2"
                  aria-label={`Remove ${name} range ${i + 1}`}
                  onClick={() => onChange(ranges.filter((_, j) => j !== i))}
                >
                  ✕
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {more && (
        <div className="col-span-2 flex flex-wrap gap-1 sm:order-last sm:basis-full sm:justify-end">
          {!closed && (
            <Button variant="ghost" className="px-3 text-xs" aria-label={`Add more hours on ${name}`} onClick={addRange}>
              + Add hours
            </Button>
          )}
          <Button
            variant="ghost"
            className={cn("px-3 text-xs", is24 && "bg-primary-light")}
            aria-label={`Open ${name} 24 hours`}
            aria-pressed={is24}
            onClick={() => onChange([{ start: 0, end: 24 }])}
          >
            Open 24 hours
          </Button>
          {onCopyToAll && (
            <Button variant="ghost" className="px-3 text-xs" aria-label={`Copy ${name} to all days`} onClick={onCopyToAll}>
              Copy to all days
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------
// Rates
// ---------------------------------------------------------------------------

function RuleRow({
  rule,
  index,
  onChange,
  onRemove,
}: {
  rule: RateRule;
  index: number;
  onChange: (r: RateRule) => void;
  onRemove: () => void;
}) {
  const n = index + 1;
  function toggleDay(d: number) {
    const days = rule.days.includes(d) ? rule.days.filter((x) => x !== d) : [...rule.days, d];
    onChange({ ...rule, days });
  }
  return (
    <li className="space-y-3 rounded-xl border border-border p-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">Rate {n}</p>
        <Button variant="ghost-danger" className="px-3 text-xs" onClick={onRemove}>
          Remove
        </Button>
      </div>
      <fieldset>
        <legend className="sr-only">Days for rate {n}</legend>
        <div className="flex flex-wrap gap-1">
          {WEEKDAY_ORDER.map((d) => {
            const on = rule.days.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={`${WEEKDAY_LONG[d]} for rate ${n}`}
                onClick={() => toggleDay(d)}
                className={cn(
                  "min-h-11 min-w-11 rounded-xl px-2 text-xs font-semibold transition-colors",
                  on ? "bg-primary text-on-primary" : "border border-border bg-surface text-muted hover:text-text",
                )}
              >
                {WEEKDAY_SHORT[d]}
              </button>
            );
          })}
          <Button
            variant="ghost"
            className="px-3 text-xs"
            onClick={() => onChange({ ...rule, days: rule.days.length === 7 ? [] : [...ALL_DAYS] })}
          >
            {rule.days.length === 7 ? "Clear" : "All days"}
          </Button>
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <HourSelect
          label={`Rate ${n} starts`}
          value={rule.start}
          options={HOURS}
          format={hour12}
          onChange={(start) => onChange({ ...rule, start, end: Math.min(Math.max(rule.end, start + 1), start + 24) })}
        />
        <span className="text-sm text-muted">to</span>
        <HourSelect
          label={`Rate ${n} ends`}
          value={rule.end}
          options={Array.from({ length: 24 }, (_, k) => rule.start + 1 + k)}
          format={endLabel}
          onChange={(end) => onChange({ ...rule, end })}
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium">Price per hour (₱)</span>
          <Input
            type="number"
            inputMode="decimal"
            min={1}
            step="1"
            className="w-32"
            value={Number.isFinite(rule.rate) && rule.rate !== 0 ? rule.rate : ""}
            onChange={(e) => onChange({ ...rule, rate: e.target.value === "" ? 0 : Number(e.target.value) })}
          />
        </label>
        <label className="block min-w-40 flex-1">
          <span className="mb-1 block text-xs font-medium">Label (optional)</span>
          <Input
            maxLength={40}
            placeholder="e.g. Night rate"
            value={rule.label}
            onChange={(e) => onChange({ ...rule, label: e.target.value })}
          />
        </label>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------

export function ScheduleEditor({
  venueId,
  isActive,
  initialHours,
  initialRates,
}: {
  venueId: string;
  /** At least one court is active, so every open hour needs a rate. */
  isActive: boolean;
  initialHours: StoredRange[];
  initialRates: StoredRate[];
}) {
  const [week, setWeek] = useState<WeekHours>(() => fromStoredHours(initialHours));
  const [rules, setRules] = useState<RateRule[]>(() => groupRates(initialRates));
  const [dirty, setDirty] = useState(false);
  const [result, setResult] = useState<{ error?: string; message?: string }>({});
  // What the last shortcut overwrote, for Undo.
  const [before, setBefore] = useState<{ week: WeekHours; rules: RateRule[] } | null>(null);
  const [pending, startTransition] = useTransition();
  const [perDay, setPerDay] = useState(() => !sameEveryDay(fromStoredHours(initialHours)));
  const [closedHours, setClosedHours] = useState<Record<number, UiRange[]>>({});
  const uniform = sameEveryDay(week);
  const together = uniform && !perDay;

  // When the saved schedule changes on the server (after a save) and there are
  // no unsaved edits, load it into the editor.
  const savedKey = JSON.stringify([initialHours, initialRates]);
  const [loadedKey, setLoadedKey] = useState(savedKey);
  if (savedKey !== loadedKey) {
    setLoadedKey(savedKey);
    if (!dirty) {
      setWeek(fromStoredHours(initialHours));
      setRules(groupRates(initialRates));
    }
  }

  const hourErrors = useMemo(() => validateWeek(week), [week]);
  const ruleErrors = useMemo(() => validateRules(rules), [rules]);
  const stored = useMemo(
    () => ({ hours: hourErrors.length ? [] : toStoredHours(week), rates: ruleErrors.length ? [] : expandRates(rules) }),
    [week, rules, hourErrors, ruleErrors],
  );
  const gaps = useMemo(
    () => (hourErrors.length || ruleErrors.length ? [] : describeGaps(pricingGaps(stored.hours, stored.rates))),
    [stored, hourErrors, ruleErrors],
  );

  function setDay(day: number, ranges: UiRange[]) {
    // Closing a day, 24 hrs and removing a range throw hours away.
    const lost = ranges.length < week[day].length || (ranges.length === 1 && ranges[0].start === 0 && ranges[0].end === 24);
    setBefore(lost ? { week, rules } : null);
    if (ranges.length === 0) setClosedHours((c) => ({ ...c, [day]: week[day] }));
    setWeek((w) => w.map((r, d) => (d === day ? ranges : r)));
    setDirty(true);
    setResult({});
  }
  function setEveryDay(ranges: UiRange[]) {
    const lost = ranges.length < week[0].length || (ranges.length === 1 && ranges[0].start === 0 && ranges[0].end === 24);
    setBefore(lost ? { week, rules } : null);
    setWeek((w) => w.map(() => ranges.map((r) => ({ ...r }))));
    setDirty(true);
    setResult({});
  }
  function undo() {
    if (!before) return;
    setWeek(before.week);
    setRules(before.rules);
    setBefore(null);
    setDirty(true);
  }
  function copyToAll(day: number) {
    setBefore({ week, rules });
    setWeek((w) => w.map(() => w[day].map((r) => ({ ...r }))));
    setDirty(true);
    setResult({});
  }
  function setRule(i: number, rule: RateRule) {
    setBefore(null);
    setRules((rs) => rs.map((r, j) => (j === i ? rule : r)));
    setDirty(true);
    setResult({});
  }
  function addRule() {
    setRules((rs) => {
      const last = rs[rs.length - 1];
      const start = last && last.end < 24 ? last.end : 0;
      return [...rs, { key: newRuleKey(), days: [...ALL_DAYS], start, end: 24, rate: 0, label: "" }];
    });
    setDirty(true);
    setResult({});
  }

  function save() {
    if (hourErrors.length || ruleErrors.length) return;
    startTransition(async () => {
      const res = await reachServer(() => saveVenueSchedule(venueId, stored), {});
      setResult(res);
      if (!res.error) {
        setDirty(false);
        setBefore(null);
      }
    });
  }

  const blocked = hourErrors.length > 0 || ruleErrors.length > 0 || (isActive && gaps.length > 0);
  const firstProblem = hourErrors[0] ?? ruleErrors[0] ?? (isActive && gaps.length > 0 ? `No rate for ${gaps[0]}.` : null);

  return (
    <div className="space-y-6">
      <div id="schedule-hours" className="scroll-mt-20 space-y-2">
        <h3 className="font-semibold">Opening hours</h3>
        <p className="text-sm text-muted">
          Bookings are by the hour. To stay open past midnight, pick a closing time marked &ldquo;next day&rdquo;.
        </p>
        <ul className="divide-y divide-border">
          {together ? (
            <DayHours day={null} ranges={week[0]} onChange={setEveryDay} />
          ) : (
            WEEKDAY_ORDER.map((d) => (
              <DayHours
                key={d}
                day={d}
                ranges={week[d]}
                onChange={(r) => setDay(d, r)}
                onCopyToAll={() => copyToAll(d)}
                lastRanges={closedHours[d]}
              />
            ))
          )}
        </ul>
        {uniform && (
          <Button variant="secondary" onClick={() => setPerDay((p) => !p)}>
            {together ? "Set days separately" : "Edit all days together"}
          </Button>
        )}
        {hourErrors.length > 0 && (
          <Alert tone="error">
            <ul className="list-disc pl-4">
              {hourErrors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </Alert>
        )}
      </div>

      <div id="schedule-rates" className="scroll-mt-20 space-y-3">
        <h3 className="font-semibold">Hourly rates</h3>
        <p className="text-pretty text-sm text-muted">
          Set different prices by day and time, like a cheaper morning rate and a night rate. Every open hour needs a
          rate. A booking is charged hour by hour.
        </p>
        {rules.length === 0 && <p className="text-sm">No rates yet.</p>}
        <ul className="space-y-3">
          {rules.map((r, i) => (
            <RuleRow
              key={r.key}
              rule={r}
              index={i}
              onChange={(rule) => setRule(i, rule)}
              onRemove={() => {
                setBefore({ week, rules });
                setRules((rs) => rs.filter((_, j) => j !== i));
                setDirty(true);
                setResult({});
              }}
            />
          ))}
        </ul>
        <Button variant="secondary" onClick={addRule}>
          + Add rate
        </Button>
        {ruleErrors.length > 0 && (
          <Alert tone="error">
            <ul className="list-disc pl-4">
              {ruleErrors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </Alert>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">Week at a glance</h3>
        <WeekTimeline hours={stored.hours} rates={ruleErrors.length ? expandRates(rules.filter((r) => validateRules([r]).length === 0)) : stored.rates} />
        {gaps.length > 0 && (
          <Alert tone={isActive ? "error" : "warning"}>
            <p className="font-medium">These open hours have no rate:</p>
            <p className="mt-1">{gaps.slice(0, 8).join(" · ")}{gaps.length > 8 ? ` and ${gaps.length - 8} more` : ""}</p>
            <p className="mt-1">
              {isActive
                ? "Active courts must have a rate for every open hour. Add a rate or close those hours."
                : "You can save, but courts can't be activated until every open hour has a rate."}
            </p>
          </Alert>
        )}
      </div>

      {(dirty || blocked || before || result.error || result.message) && (
      <div
        data-unsaved={dirty ? "" : undefined}
        className="sticky bottom-20 z-10 flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface p-3 shadow-lg lg:bottom-4"
      >
        <Button onClick={save} disabled={pending || blocked || !dirty}>
          {pending ? "Saving…" : "Save hours & rates"}
        </Button>
        <span className="text-sm" role="status">
          {result.error ? (
            <span className="text-error">{result.error}</span>
          ) : result.message ? (
            <span className="text-success">✓ {result.message}</span>
          ) : dirty ? (
            <span className="text-muted">Unsaved changes</span>
          ) : null}
        </span>
        {before && (
          <Button variant="secondary" onClick={undo}>
            Undo
          </Button>
        )}
        {blocked && firstProblem && (
          <a
            href={hourErrors.length ? "#schedule-hours" : "#schedule-rates"}
            className="inline-flex min-h-11 basis-full items-center text-sm font-semibold text-error underline"
          >
            Can&apos;t save yet: {firstProblem}
          </a>
        )}
      </div>
      )}
    </div>
  );
}
