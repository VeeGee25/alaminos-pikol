"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
// To change what the phone shows, overwrite this file (portrait, about 390×844).
import screen from "@/public/images/phone-screen.png";

/** Side buttons: volume on the left, power on the right. */
const BUTTONS = ["-left-[3px] top-28 h-10", "-left-[3px] top-44 h-14", "-right-[3px] top-36 h-20"];

/**
 * A phone showing one screenshot. It is drawn in CSS first; once three.js has
 * loaded, a 3D phone of the same size takes over (see ./phone/scene). The CSS
 * one stays if WebGL is unavailable.
 */
export function PhoneMockup() {
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let unmount: (() => void) | undefined;
    // Load three.js only when the section is about to scroll into view (a bigger margin
    // could pull it into the initial load).
    const near = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        try {
          const { mountPhone } = await import("./phone/scene");
          if (cancelled) return;
          const cleanUp = await mountPhone({
            canvas: canvas.current!,
            frame: frame.current!,
            area: root.current!.closest("section")!,
            src: screen.src,
            onReady: () => setLive(true),
            onLost: () => setLive(false),
          });
          if (cancelled) cleanUp();
          else unmount = cleanUp;
        } catch {
          // No WebGL: the CSS phone stays.
        }
      },
      { rootMargin: "100px" },
    );
    near.observe(root.current!);
    return () => {
      cancelled = true;
      near.disconnect();
      unmount?.();
    };
  }, []);

  return (
    <div ref={root} className="relative mx-auto w-full max-w-[13rem] sm:max-w-[19rem]">
      {/* Bigger than the phone, so neither turning nor the balls beside it get clipped. */}
      <canvas
        ref={canvas}
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -left-1/2 -top-[15%] z-10 h-[130%] w-[200%] sm:-left-[30%] sm:w-[160%]",
          !live && "invisible",
        )}
      />
      <div ref={frame} className={cn("relative rotate-6", live && "opacity-0")}>
        {BUTTONS.map((position) => (
          <span key={position} aria-hidden="true" className={`absolute w-1 rounded-sm bg-closed ${position}`} />
        ))}
        {/* Metal edge, then the black bezel, then the screen. */}
        <div className="relative rounded-[3.1rem] bg-gradient-to-br from-closed-soft via-closed to-closed-soft p-[3px] shadow-[-18px_30px_60px] shadow-primary-deep/30">
          <div className="rounded-[2.95rem] bg-black p-2">
            <div className="relative aspect-[390/844] overflow-hidden rounded-[2.45rem] bg-white">
              <Image
                src={screen}
                alt="Two hours, 5 PM and 6 PM, picked on a court page in the Alaminos Pikol app"
                fill
                sizes="(min-width: 640px) 19rem, 13rem"
                className="object-cover object-top"
              />
              <span aria-hidden="true" className="absolute left-1/2 top-2.5 h-6 w-24 -translate-x-1/2 rounded-full bg-black" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
