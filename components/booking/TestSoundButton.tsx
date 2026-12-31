"use client";

import { chime } from "@/lib/chime";

export function TestSoundButton() {
  return (
    <button type="button" onClick={chime} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">
      Test sound
    </button>
  );
}
