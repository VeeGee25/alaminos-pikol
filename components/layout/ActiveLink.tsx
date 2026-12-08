"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** True when `pathname` is `href` or below it ("#" links are never active). */
export function isActivePath(pathname: string, href: string, also: readonly string[] = [], exact = false) {
  if (href.includes("#")) return false;
  const hit = (h: string) => (h === "/" || exact ? pathname === h : pathname === h || pathname.startsWith(`${h}/`));
  return hit(href) || also.some(hit);
}

export interface ActiveLinkProps {
  href: string;
  className: string;
  activeClassName: string;
  inactiveClassName: string;
  /** Other path prefixes that also mark this link active. */
  also?: readonly string[];
  exact?: boolean;
  children: ReactNode;
}

/**
 * Link that highlights itself on the current path. Reads the URL, so render it
 * through <NavLink> (which wraps it in Suspense with an inactive fallback).
 */
export function ActiveLink({ href, className, activeClassName, inactiveClassName, also, exact, children }: ActiveLinkProps) {
  const active = isActivePath(usePathname(), href, also, exact);
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={cn(className, active ? activeClassName : inactiveClassName)}>
      {children}
    </Link>
  );
}
