"use client";

import { useEffect, useId, useState, type RefObject } from "react";

/** Width of the curved rim that bends what is behind the glass, in pixels. */
const RIM = 28;

/**
 * A displacement map: red shifts sideways, green shifts up and down, and mid
 * grey leaves the middle of the pane undistorted.
 */
function lensMap(w: number, h: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<linearGradient id="x"><stop stop-color="#f00"/><stop offset="1" stop-color="#000"/></linearGradient>
<linearGradient id="y" x2="0" y2="1"><stop stop-color="#0f0"/><stop offset="1" stop-color="#000"/></linearGradient>
<rect width="100%" height="100%" fill="#000"/>
<rect width="100%" height="100%" fill="url(#x)"/>
<rect width="100%" height="100%" fill="url(#y)" style="mix-blend-mode:screen"/>
<rect x="${RIM}" y="${RIM}" width="${w - RIM * 2}" height="${h - RIM * 2}" rx="24" fill="#808000" style="filter:blur(12px)"/>
</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/**
 * Moves the highlight with the pointer and, in Chromium browsers, adds edge
 * refraction. Other browsers can't use an SVG filter on a backdrop, so they keep
 * the blurred glass from the stylesheet. Returns the filter to render.
 */
export function useLiquidGlass(ref: RefObject<HTMLElement | null>) {
  const id = useId();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const move = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      el.style.setProperty("--glass-x", `${e.clientX - box.left}px`);
      el.style.setProperty("--glass-y", `${e.clientY - box.top}px`);
    };
    el.addEventListener("pointermove", move);

    let observer: ResizeObserver | undefined;
    if ("chrome" in window) {
      observer = new ResizeObserver(() => setSize({ w: el.offsetWidth, h: el.offsetHeight }));
      observer.observe(el);
    }
    return () => {
      el.removeEventListener("pointermove", move);
      observer?.disconnect();
    };
  }, [ref]);

  useEffect(() => {
    if (size) ref.current?.style.setProperty("backdrop-filter", `url("#${id}") blur(10px) saturate(1.8) brightness(1.15)`);
  }, [ref, size, id]);

  if (!size) return null;
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage href={lensMap(size.w, size.h)} x="0" y="0" width={size.w} height={size.h} result="map" />
        <feDisplacementMap in="SourceGraphic" in2="map" scale="60" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}
