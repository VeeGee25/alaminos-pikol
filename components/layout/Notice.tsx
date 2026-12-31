"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { NOTICES, type NoticeCode } from "@/lib/notices";

/** Shows the `?notice=` message once, then drops it from the address bar. */
export function Notice() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const code = params.get("notice");
  const [shown, setShown] = useState<{ text: string; path: string } | null>(null);

  // Kept in state: the message has to outlive the parameter that asked for it.
  if (code && Object.hasOwn(NOTICES, code)) {
    const text = NOTICES[code as NoticeCode];
    if (shown?.text !== text || shown.path !== pathname) setShown({ text, path: pathname });
  }

  useEffect(() => {
    if (!code) return;
    const rest = new URLSearchParams(params);
    rest.delete("notice");
    router.replace(rest.size ? `${pathname}?${rest}` : pathname, { scroll: false });
  }, [code, params, pathname, router]);

  if (!shown || shown.path !== pathname) return null;
  return (
    <div className="mx-auto max-w-6xl px-4 pt-3">
      <Alert tone={shown.text === NOTICES.link_used ? "info" : "success"}>{shown.text}</Alert>
    </div>
  );
}
