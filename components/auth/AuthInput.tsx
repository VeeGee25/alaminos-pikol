"use client";

import { useId, useState, type InputHTMLAttributes } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { FormError } from "@/components/ui/FormError";
import { cn } from "@/lib/cn";

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  icon: IconName;
  /** Shown as the placeholder and read out as the field's name. */
  label: string;
  errors?: string[];
}

/** Underlined input with a leading icon; password fields get a show/hide toggle. */
export function AuthInput({ icon, label, errors, type, ...props }: Props) {
  const id = useId();
  const errorId = `${id}-error`;
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";
  return (
    <div>
      <div
        className={cn(
          "flex items-center gap-3 border-b-2 px-2 focus-within:border-primary",
          errors?.length ? "border-error" : "border-border",
        )}
      >
        <Icon name={icon} className="h-5 w-5 shrink-0 text-muted" />
        <input
          id={id}
          type={isPassword && shown ? "text" : type}
          aria-label={label}
          aria-invalid={errors?.length ? true : undefined}
          aria-describedby={errors?.length ? errorId : undefined}
          placeholder={label}
          className="min-h-11 w-full min-w-0 bg-transparent text-base text-text placeholder:text-muted [@media(max-height:720px)]:min-h-10"
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            aria-label={shown ? "Hide password" : "Show password"}
            aria-pressed={shown}
            onClick={() => setShown(!shown)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:text-text"
          >
            <Icon name={shown ? "eye" : "eyeOff"} />
          </button>
        )}
      </div>
      <FormError id={errorId} message={errors?.[0]} />
    </div>
  );
}
