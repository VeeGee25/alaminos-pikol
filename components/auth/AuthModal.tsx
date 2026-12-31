"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { useLiquidGlass } from "@/components/ui/useLiquidGlass";

interface Props {
  label: string;
  /** Opened directly by URL, so there is no earlier page to go back to. */
  standalone?: boolean;
  children: ReactNode;
}

export function AuthModal({ path, ...props }: Props & { path: string }) {
  // The slot keeps its content after you navigate elsewhere (say, once signed
  // in), so only show the dialog while the URL is still the one it was opened for.
  return usePathname() === path ? <Dialog {...props} /> : null;
}

function Dialog({ label, standalone = false, children }: Props) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  // Once something is typed, a stray tap outside must not throw it away.
  const typed = useRef(false);
  // Opened directly from a venue's calendar: closing goes back there, not home.
  const close = () => {
    if (!standalone) return router.back();
    const next = new URLSearchParams(window.location.search).get("next");
    router.replace(next?.startsWith("/venues/") ? next : "/");
  };

  const filter = useLiquidGlass(ref);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    // Start on the dialog itself, so the close button has no focus ring on open.
    dialog.focus();
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = "";
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      tabIndex={-1}
      style={{ outline: "none" }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onInput={() => {
        typed.current = true;
      }}
      onMouseDown={(e) => {
        // The dialog itself is only hit on the backdrop; its content fills it.
        if (e.target === e.currentTarget && !typed.current) close();
      }}
      className="liquid-glass liquid-glass-dense m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-[2rem] p-0 text-text backdrop:bg-black/30"
    >
      {filter}
      <div className="relative">
        <button
          type="button"
          aria-label="Close"
          onClick={close}
          className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full text-2xl leading-none text-muted hover:bg-border/50"
        >
          &times;
        </button>
        {children}
      </div>
    </dialog>
  );
}
