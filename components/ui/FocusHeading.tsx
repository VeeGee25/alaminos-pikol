"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Takes focus when it appears, so a finished action is seen and read out. */
export function FocusHeading({
  focus = true,
  as: Tag = "h2",
  className = "text-lg font-bold",
  children,
}: {
  focus?: boolean;
  as?: "h2" | "p";
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  return (
    <Tag ref={ref} tabIndex={-1} className={className}>
      {children}
    </Tag>
  );
}
