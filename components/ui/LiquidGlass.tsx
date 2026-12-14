"use client";

import { useRef, type HTMLAttributes, type Ref } from "react";
import { cn } from "@/lib/cn";
import { useLiquidGlass } from "./useLiquidGlass";

/**
 * A liquid glass pane: `<LiquidGlass as="li" className="rounded-card p-6">`.
 * Set the corner radius and padding with className. The glass sets its own
 * background, border and shadow, and only shows where there is something behind
 * it to blur. For an element this can't render (such as a <dialog>), use the
 * `liquid-glass` class with the useLiquidGlass hook, as AuthModal does.
 */
export function LiquidGlass({
  as = "div",
  className,
  children,
  ...props
}: HTMLAttributes<HTMLElement> & { as?: "div" | "li" | "section" | "article" | "aside" }) {
  const Tag = as as "div";
  const ref = useRef<HTMLElement>(null);
  const filter = useLiquidGlass(ref);
  return (
    <Tag ref={ref as Ref<HTMLDivElement>} className={cn("liquid-glass", className)} {...props}>
      {filter}
      {children}
    </Tag>
  );
}
