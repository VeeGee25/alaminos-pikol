/**
 * Landing-page illustrations (photos live in lib/photos.ts). Colors come from
 * theme tokens via CSS variables. Decorative (aria-hidden).
 */
import { Icon } from "@/components/layout/Icon";
import { cn } from "@/lib/cn";

const v = (name: string) => `var(--color-${name})`;

/** Where the pins' tips sit, as percentages of the map. */
const MAP_PINS = [
  { left: "16%", top: "34%" },
  { left: "37%", top: "60%" },
  { left: "66%", top: "29%" },
  { left: "48%", top: "91%" },
];

/** Stylized street map with pickleball pins and a city label. */
export function MapArt({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("relative overflow-hidden rounded-2xl", className)}>
      <svg viewBox="0 0 600 280" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <rect width="600" height="280" fill={v("background")} />
        {/* Parks and water */}
        <g fill={v("primary-light")} opacity="0.6">
          <path d="M20 190 L 96 182 L 104 250 L 30 262 Z" />
          <path d="M330 18 L 398 14 L 392 70 L 336 76 Z" />
          <path d="M470 196 L 570 184 L 580 244 L 486 256 Z" />
        </g>
        <path d="M108 232 C 140 214, 158 244, 190 228 S 232 218, 246 232" fill="none" stroke={v("sea")} strokeWidth="8" strokeLinecap="round" />
        {/* Side streets */}
        <g stroke={v("surface")} strokeWidth="5" fill="none">
          <path d="M0 40 L 190 70 L 330 52" />
          <path d="M60 0 L 82 130 L 40 280" />
          <path d="M0 150 L 150 136 L 300 160" />
          <path d="M210 0 L 232 110 L 300 160 L 320 280" />
          <path d="M300 96 L 440 110 L 600 74" />
          <path d="M440 110 L 452 280" />
          <path d="M520 0 L 534 92" />
          <path d="M320 228 L 600 150" />
        </g>
        {/* Main roads */}
        <g stroke={v("surface")} strokeWidth="13" fill="none">
          <path d="M0 108 C 140 92, 260 140, 600 130" />
          <path d="M160 0 C 150 90, 186 170, 176 280" />
          <path d="M420 0 C 400 90, 372 180, 380 280" />
        </g>
      </svg>
      {MAP_PINS.map((p) => (
        <svg key={p.left} viewBox="0 0 28 36" style={p} className="absolute h-11 w-9 -translate-x-1/2 -translate-y-full drop-shadow-md">
          <path d="M14 36S1 24 1 14a13 13 0 1 1 26 0c0 10-13 22-13 22z" fill={v("primary-deep")} />
          <circle cx="14" cy="14" r="8.5" fill={v("accent")} />
          <g fill={v("primary-deep")}>
            {[[14, 14], [14, 9], [14, 19], [9.5, 12], [18.5, 12], [10.5, 17.5], [17.5, 17.5]].map(([cx, cy]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.3" />
            ))}
          </g>
        </svg>
      ))}
      <p className="absolute bottom-[14%] right-[4%] flex items-center gap-2 rounded-xl bg-primary-dark px-4 py-3 text-sm font-semibold leading-tight text-on-primary shadow-md">
        <Icon name="pin" className="h-6 w-6 shrink-0 text-accent" />
        <span>
          Alaminos,
          <br />
          Pangasinan
        </span>
      </p>
    </div>
  );
}
