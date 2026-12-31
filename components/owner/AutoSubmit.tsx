"use client";

import type { ComponentProps } from "react";
import { Select } from "@/components/ui/Select";

/** A filter that applies as soon as it changes. */
export function AutoSubmitSelect(props: ComponentProps<typeof Select>) {
  return <Select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}

/** A date filter that applies once a full date is in (typing a year passes through 0002 first). */
export function AutoSubmitDate({ defaultValue, ...props }: ComponentProps<"input"> & { defaultValue: string }) {
  return (
    <input
      {...props}
      type="date"
      defaultValue={defaultValue}
      onChange={(e) => {
        const value = e.currentTarget.value;
        if (value >= "2000-01-01" && value !== defaultValue) e.currentTarget.form?.requestSubmit();
      }}
    />
  );
}
