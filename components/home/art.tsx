/**
 * Landing-page illustrations (photos live in lib/photos.ts). Colors come from
 * theme tokens via CSS variables. Decorative (aria-hidden).
 */
import { cn } from "@/lib/cn";

const v = (name: string) => `var(--color-${name})`;

/** Stylized city map with streets, water and venue pins. */
export function MapArt({ className }: { className?: string }) {
  const pins = [
    { x: 118, y: 72 },
    { x: 236, y: 118 },
    { x: 330, y: 58 },
    { x: 176, y: 176 },
  ];
  return (
    <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={cn("h-full w-full", className)}>
      <rect width="400" height="260" fill={v("surface")} />
      {/* Blocks */}
      <g fill={v("sand")}>
        <rect x="20" y="20" width="70" height="60" rx="6" />
        <rect x="150" y="20" width="60" height="70" rx="6" />
        <rect x="260" y="140" width="70" height="40" rx="6" />
        <rect x="30" y="140" width="80" height="50" rx="6" />
      </g>
      <rect x="150" y="130" width="70" height="30" rx="6" fill={v("primary-light")} />
      {/* Water */}
      <path d="M210 260 C 260 200, 330 220, 400 180 L 400 260 Z" fill={v("sea")} />
      <path d="M240 250 C 290 215, 340 225, 400 200" fill="none" stroke={v("surface")} strokeWidth="2" opacity="0.6" />
      <ellipse cx="350" cy="236" rx="14" ry="6" fill={v("sea-deep")} />
      {/* Streets */}
      <g stroke={v("border")} strokeWidth="14" strokeLinecap="round" fill="none">
        <path d="M0 110 L 400 95" />
        <path d="M120 0 L 140 260" />
        <path d="M250 0 L 225 260" />
        <path d="M0 205 C 120 200, 170 210, 230 230" />
      </g>
      <g stroke={v("surface")} strokeWidth="2" strokeDasharray="6 6" fill="none">
        <path d="M0 110 L 400 95" />
        <path d="M120 0 L 140 260" />
      </g>
      {/* Pins */}
      {pins.map((p) => (
        <g key={`${p.x}-${p.y}`} transform={`translate(${p.x - 14} ${p.y - 36})`}>
          <ellipse cx="14" cy="37" rx="7" ry="2.5" fill={v("primary-deep")} opacity="0.25" />
          <path d="M14 36s-12-11-12-20a12 12 0 1 1 24 0c0 9-12 20-12 20z" fill={v("primary")} />
          <circle cx="14" cy="16" r="5" fill={v("accent")} />
        </g>
      ))}
      {/* You are here */}
      <circle cx="300" cy="104" r="14" fill={v("primary")} opacity="0.15" className="motion-safe:animate-ping [transform-box:fill-box] [transform-origin:center]" />
      <circle cx="300" cy="104" r="6" fill={v("primary")} stroke={v("surface")} strokeWidth="2.5" />
    </svg>
  );
}
