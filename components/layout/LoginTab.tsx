"use client";

import { useReturnHref } from "@/lib/hooks/useReturnHref";
import { Tab } from "./MobileTab";

/** The phone tab bar's "Log in", which brings the visitor back to this page. */
export function LoginTab() {
  const href = useReturnHref();
  return <Tab href={href("/login")} label="Log in" icon="user" />;
}
