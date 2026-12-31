"use client";

import { useState, type ComponentPropsWithRef } from "react";
import { Icon } from "@/components/layout/Icon";
import { Field } from "@/components/ui/Field";

type Props = Omit<ComponentPropsWithRef<typeof Field>, "type" | "trailing">;

/** A password `Field` with a show/hide button. */
export function PasswordField(props: Props) {
  const [shown, setShown] = useState(false);
  return (
    <Field
      {...props}
      type={shown ? "text" : "password"}
      trailing={
        <button
          type="button"
          aria-label={shown ? `Hide ${props.label.toLowerCase()}` : `Show ${props.label.toLowerCase()}`}
          onClick={() => setShown(!shown)}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-xl text-muted hover:text-text"
        >
          <Icon name={shown ? "eye" : "eyeOff"} />
        </button>
      }
    />
  );
}
