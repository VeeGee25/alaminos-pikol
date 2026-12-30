"use client";

import { useState, useSyncExternalStore } from "react";
import { Checkbox } from "@/components/ui/Checkbox";
import { setShake, shakeEnabled, shakeSupported, subscribeShake } from "@/lib/reports/shake";

const never = () => false;

/** Turns shake to report on or off. Renders nothing on devices that can't shake. */
export function ShakeToggle() {
  const supported = useSyncExternalStore(subscribeShake, shakeSupported, never);
  const enabled = useSyncExternalStore(subscribeShake, shakeEnabled, never);
  const [denied, setDenied] = useState(false);
  if (!supported) return null;

  return (
    <div className="space-y-1">
      <Checkbox
        label="Shake your phone to report a problem"
        checked={enabled}
        onChange={async (e) => {
          const wanted = e.target.checked;
          setDenied((await setShake(wanted)) !== wanted);
        }}
      />
      {denied && <p className="text-sm text-error">Motion access was not allowed. Check your browser settings.</p>}
    </div>
  );
}
