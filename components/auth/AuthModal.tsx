"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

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
  const close = () => (standalone ? router.replace("/") : router.back());

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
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
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onMouseDown={(e) => {
        // The dialog itself is only hit on the backdrop; its content fills it.
        if (e.target === e.currentTarget) close();
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-card bg-surface p-0 text-text shadow-2xl backdrop:bg-black/60"
    >
      <div className="relative px-1 pb-1 pt-12">
        <button
          type="button"
          aria-label="Close"
          onClick={close}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-2xl leading-none text-muted hover:bg-border/50"
        >
          &times;
        </button>
        {children}
      </div>
    </dialog>
  );
}
