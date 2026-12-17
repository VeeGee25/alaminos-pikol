"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClasses, type ButtonProps } from "./Button";

export const HOLD_MS = 3000;

const COARSE = "(pointer: coarse)";

function subscribe(cb: () => void) {
  const mq = window.matchMedia(COARSE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** True on touch devices (phones, tablets). False on the server and on desktop. */
export function useTouchDevice(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(COARSE).matches,
    () => false,
  );
}

export interface DeleteButtonProps extends Omit<ButtonProps, "onClick" | "type" | "children"> {
  children: ReactNode;
  /** Shown while the form it belongs to is submitting. */
  pendingText?: string;
  /** Desktop only: the question asked before deleting. Leave out when a dialog already confirms. */
  confirmMessage?: string;
  /** What to do once confirmed. Default: submit the form the button sits in. */
  onConfirm?: () => void;
}

/**
 * A delete button. On a phone or tablet it must be pressed and held for 3
 * seconds (a stray tap does nothing). On desktop a click asks for confirmation.
 */
export function DeleteButton({
  children,
  pendingText,
  confirmMessage,
  onConfirm,
  variant = "danger",
  size,
  fullWidth,
  className,
  disabled,
  ...rest
}: DeleteButtonProps) {
  const { pending } = useFormStatus();
  const touch = useTouchDevice();
  const ref = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | null>(null);
  const [holding, setHolding] = useState(false);
  const off = disabled || pending;

  function confirmed() {
    if (onConfirm) onConfirm();
    else ref.current?.form?.requestSubmit();
  }
  function start() {
    if (off || timer.current !== null) return;
    setHolding(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setHolding(false);
      confirmed();
    }, HOLD_MS);
  }
  function cancel() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- cancel only touches refs and state setters
  useEffect(() => cancel, []);

  const classes = buttonClasses({ variant, size, fullWidth, className: `${className ?? ""} relative overflow-hidden` });

  if (!touch) {
    return (
      <button
        ref={ref}
        type="button"
        className={classes}
        disabled={off}
        aria-busy={pending || undefined}
        onClick={() => {
          if (!confirmMessage || window.confirm(confirmMessage)) confirmed();
        }}
        {...rest}
      >
        {pending ? (pendingText ?? "Please wait…") : children}
      </button>
    );
  }

  return (
    <button
      ref={ref}
      type="button"
      className={`${classes} touch-none select-none`}
      disabled={off}
      aria-busy={pending || undefined}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={cancel}
      onBlur={cancel}
      onContextMenu={(e) => e.preventDefault()}
      {...rest}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 bg-black/30"
        style={{ width: holding ? "100%" : "0%", transition: holding ? `width ${HOLD_MS}ms linear` : "none" }}
      />
      <span className="relative inline-flex items-center justify-center gap-2">
        {pending ? (pendingText ?? "Please wait…") : holding ? "Keep holding…" : children}
      </span>
    </button>
  );
}
