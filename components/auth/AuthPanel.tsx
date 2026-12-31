import type { ReactNode } from "react";
import { LogoMark } from "@/components/layout/Logo";
import { FocusHeading } from "@/components/ui/FocusHeading";

/**
 * Contents of the login and sign-up modal. Spacing tightens on short screens so
 * neither form needs to scroll.
 */
export function AuthPanel({
  title,
  subtitle,
  children,
  footer,
  focusTitle = false,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
  /** For a view that replaces a form: take focus so it is read out. */
  focusTitle?: boolean;
}) {
  return (
    <div className="relative isolate overflow-hidden px-7 pb-6 pt-7 sm:px-10 [@media(max-height:720px)]:pb-4 [@media(max-height:720px)]:pt-4">
      <Swoosh className="-left-1 -top-1" />
      <Swoosh className="-bottom-1 -right-1 rotate-180" />
      <div className="text-center">
        <div className="flex flex-col items-center gap-1 [@media(max-height:720px)]:flex-row [@media(max-height:720px)]:justify-center [@media(max-height:720px)]:gap-2">
          <LogoMark className="h-12 w-12 [@media(max-height:720px)]:h-8 [@media(max-height:720px)]:w-8" />
          <p className="text-xl font-extrabold italic tracking-tight text-primary-deep">
            Alaminos <span className="text-leaf">Pikol</span>
          </p>
        </div>
        <FocusHeading
          focus={focusTitle}
          className="mt-3 text-3xl font-bold text-primary-deep outline-none [@media(max-height:720px)]:mt-1.5 [@media(max-height:720px)]:text-2xl"
        >
          {title}
        </FocusHeading>
        <span aria-hidden="true" className="mx-auto mt-1.5 block h-1 w-14 rounded-full bg-leaf" />
        <p className="mt-2 text-sm text-muted [@media(max-height:620px)]:hidden">{subtitle}</p>
      </div>
      <div className="mt-4 space-y-3 [@media(max-height:720px)]:mt-2 [@media(max-height:720px)]:space-y-2">{children}</div>
      <p className="mt-2 text-center text-sm text-muted [@media(max-height:720px)]:mt-1">{footer}</p>
    </div>
  );
}

function Swoosh({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 160 110" className={`pointer-events-none absolute -z-10 w-36 text-leaf ${className}`} fill="currentColor">
      <path d="M0 0H160C112 6 82 26 56 50S18 92 0 110Z" opacity="0.1" />
      <path d="M0 0H92C66 14 50 22 34 38S10 62 0 76Z" opacity="0.14" />
    </svg>
  );
}
