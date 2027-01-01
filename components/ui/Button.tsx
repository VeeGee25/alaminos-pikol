import Link from "next/link";
import type { AnchorHTMLAttributes, ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "ghost-danger" | "danger" | "danger-soft" | "accent" | "outline-light";
type Size = "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-on-primary hover:bg-primary-hover",
  secondary: "border border-border bg-surface text-text hover:bg-primary-light",
  ghost: "text-primary hover:bg-primary-light",
  "ghost-danger": "text-error hover:bg-error-soft",
  danger: "bg-error text-on-primary hover:opacity-90",
  "danger-soft": "border border-error/25 bg-error-soft text-error hover:border-error",
  accent: "bg-accent text-on-accent hover:brightness-95",
  "outline-light": "border border-on-primary/40 text-on-primary hover:bg-on-primary/10",
};

const sizes: Record<Size, string> = {
  md: "min-h-11 px-5 text-sm",
  lg: "min-h-12 px-6 text-base",
};

/** Class string for button-styled elements that are neither a Button nor a LinkButton. */
export function buttonClasses({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
}: { variant?: Variant; size?: Size; fullWidth?: boolean; className?: string } = {}) {
  return cn(base, variants[variant], sizes[size], fullWidth && "w-full", className);
}

export interface ButtonProps extends ComponentPropsWithRef<"button"> {
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
}

export function Button({ variant, size, fullWidth, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses({ variant, size, fullWidth, className })} {...props} />;
}

export interface LinkButtonProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
  /** A plain <a>, for downloads, phone numbers and other sites. */
  external?: boolean;
  /** As on next/link; ignored by external links. */
  replace?: boolean;
  scroll?: boolean;
}

/** A link that looks like a button. */
export function LinkButton({ variant, size, fullWidth, className, external, replace, scroll, ...props }: LinkButtonProps) {
  const classes = buttonClasses({ variant, size, fullWidth, className });
  return external ? <a className={classes} {...props} /> : <Link className={classes} replace={replace} scroll={scroll} {...props} />;
}
