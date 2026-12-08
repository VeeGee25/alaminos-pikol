import Link from "next/link";
import { Suspense } from "react";
import { cn } from "@/lib/cn";
import { ActiveLink, type ActiveLinkProps } from "./ActiveLink";

/**
 * Navigation link with an active state. The pathname read is pushed into a
 * Suspense leaf, so layouts stay in the prerendered shell (the inactive link
 * is the fallback).
 */
export function NavLink(props: ActiveLinkProps) {
  return (
    <Suspense
      fallback={
        <Link href={props.href} className={cn(props.className, props.inactiveClassName)}>
          {props.children}
        </Link>
      }
    >
      <ActiveLink {...props} />
    </Suspense>
  );
}
