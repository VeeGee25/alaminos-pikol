"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/layout/Icon";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Textarea } from "@/components/ui/Textarea";
import { submitProblemReport, type ReportState } from "@/lib/reports/actions";
import { collectDiagnostics, OPEN_EVENT, openProblemReport, watchErrors, type OpenDetail } from "@/lib/reports/client";
import { cleanPath } from "@/lib/reports/sanitize";
import type { Diagnostics } from "@/lib/reports/schema";
import { capturePage, fitScreenshot } from "@/lib/reports/screenshot";
import { askMotionPermission, createShakeDetector, needsPermission, shakeEnabled, subscribeShake } from "@/lib/reports/shake";
import { ShakeToggle } from "./ShakeToggle";

// As soon as this loads, so errors during the first render are kept too.
if (typeof window !== "undefined") watchErrors();

interface Report {
  /** Tells one opening from the next, so a slow screenshot can't land in the wrong one. */
  key: number;
  page: string;
  diagnostics: Diagnostics;
}

/** Listens for shakes while they're switched on. */
function useShakeToReport() {
  useEffect(() => {
    let stop = () => {};
    const start = () => {
      stop();
      stop = () => {};
      if (!shakeEnabled()) return;
      const detect = createShakeDetector(() => openProblemReport());
      const onMotion = (e: DeviceMotionEvent) => {
        const a = e.accelerationIncludingGravity;
        if (a?.x != null && a.y != null && a.z != null) detect(a.x, a.y, a.z, e.timeStamp);
      };
      // iPhones ask again in each new session, and only from a tap.
      const ask = () => void askMotionPermission();
      if (needsPermission()) window.addEventListener("click", ask, { once: true });
      window.addEventListener("devicemotion", onMotion);
      stop = () => {
        window.removeEventListener("click", ask);
        window.removeEventListener("devicemotion", onMotion);
      };
    };
    start();
    const unsubscribe = subscribeShake(start);
    return () => {
      unsubscribe();
      stop();
    };
  }, []);
}

/** The "Report a problem" dialog, mounted once for the whole app. */
export function ProblemReporter() {
  const dialog = useRef<HTMLDialogElement>(null);
  const opened = useRef(0);
  const titleId = useId();
  const textId = useId();
  const [report, setReport] = useState<Report | null>(null);
  const [include, setInclude] = useState(false);
  const [shot, setShot] = useState<{ file: File; url: string } | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [shotError, setShotError] = useState("");
  const [description, setDescription] = useState("");
  const [result, setResult] = useState<ReportState>({});
  const [sending, startSending] = useTransition();
  const [ask, setAsk] = useState(false);
  const contactId = useId();
  /** The receipt, shown once the dialog has closed. */
  const [receipt, setReceipt] = useState<{ text: string; warning?: string } | null>(null);

  useShakeToReport();

  // A warning is longer and matters more, so it stays up longer.
  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => setReceipt(null), receipt.warning ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [receipt]);

  // Free the preview's memory when it's replaced.
  useEffect(() => () => {
    if (shot) URL.revokeObjectURL(shot.url);
  }, [shot]);

  useEffect(() => {
    function open(event: Event) {
      const box = dialog.current;
      if (!box || box.open) return;
      const { errorId, message, ask: asking = false } = (event as CustomEvent<OpenDetail>).detail ?? {};
      setAsk(asking);
      // Never over something the user already typed.
      if (message) setDescription((current) => current || message);
      const key = ++opened.current;
      setReport({ key, page: cleanPath(window.location.pathname), diagnostics: collectDiagnostics(errorId) });
      setInclude(false);
      setShot(null);
      setShotError("");
      setResult({});
      setReceipt(null);
      setCapturing(!asking);
      // The dialog is left out of the picture, so it can open straight away.
      if (!asking) {
        void capturePage().then((file) => {
          if (opened.current !== key) return;
          setCapturing(false);
          // Don't replace a picture the user has already picked.
          if (file) setShot((current) => current ?? { file, url: URL.createObjectURL(file) });
        });
      }
      box.showModal();
    }
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, []);

  async function chooseImage(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setShotError("");
    const small = await fitScreenshot(file);
    if (small) setShot({ file: small, url: URL.createObjectURL(small) });
    else setShotError("That picture can't be used. Try a JPEG or PNG.");
  }

  function send(form: FormData) {
    if (!report) return;
    form.set("page", report.page);
    if (include) {
      form.set("diagnostics", JSON.stringify(report.diagnostics));
      if (shot) form.set("screenshot", shot.file);
    }
    startSending(async () => {
      try {
        const next = await submitProblemReport(form);
        if (!next.sent) return setResult(next);
        setDescription("");
        dialog.current?.close();
        setReceipt({ text: ask ? "Thanks! Your question was sent." : "Thanks! Your report was sent.", warning: next.warning });
      } catch {
        setResult({ error: "Couldn't send your report. Check your connection and try again." });
      }
    });
  }

  return (
    <>
      <dialog
        ref={dialog}
        data-report-ui=""
        aria-labelledby={titleId}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] overflow-y-auto rounded-card border border-border bg-surface p-5 text-text shadow-lg backdrop:bg-text/40"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id={titleId} className="text-lg font-bold">
              {ask ? "Ask the admin" : "Report a problem"}
            </h2>
            <button
              type="button"
              aria-label="Close"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-primary-light"
              onClick={() => dialog.current?.close()}
            >
              <Icon name="x" />
            </button>
          </div>

          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              send(new FormData(e.currentTarget));
            }}
          >
            {result.error && <Alert tone="error">{result.error}</Alert>}
            <div>
              <Label htmlFor={textId}>{ask ? "Your question" : "What went wrong?"}</Label>
              <Textarea
                id={textId}
                name="description"
                rows={4}
                required
                minLength={5}
                maxLength={2000}
                autoFocus
                placeholder={ask ? "What would you like to know?" : "What were you trying to do, and what happened?"}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            {/* Only bots fill this in. */}
            <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

            {ask && (
              <div>
                <Label htmlFor={contactId}>Your email or mobile number</Label>
                <Input id={contactId} name="contact" required minLength={5} maxLength={120} />
              </div>
            )}

            {!ask && <Checkbox
              label="Include screenshot and diagnostics"
              hint="Helps us find the cause. Check the picture for anything private."
              checked={include}
              onChange={(e) => setInclude(e.target.checked)}
            />}

            {include && report && (
              <div className="space-y-3 rounded-xl border border-border p-3">
                {shot ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a local preview
                  <img src={shot.url} alt="Screenshot to be sent" className="max-h-56 w-full rounded-lg border border-border object-contain" />
                ) : (
                  <p className="text-sm text-muted">
                    {capturing ? "Taking a picture of the page…" : "No picture attached. You can add your own screenshot."}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-4 font-medium focus-within:outline-2 hover:bg-primary-light">
                    <Icon name="image" className="h-4 w-4" />
                    Use my own image
                    <input type="file" accept="image/*" className="sr-only" onChange={(e) => void chooseImage(e.currentTarget)} />
                  </label>
                  {shot && (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        // A capture still running must not bring it back.
                        opened.current++;
                        setCapturing(false);
                        setShot(null);
                      }}
                    >
                      Remove picture
                    </Button>
                  )}
                </div>
                {shotError && <p className="text-sm text-error">{shotError}</p>}
                <details className="text-xs text-muted">
                  <summary className="cursor-pointer py-1 font-medium">What else is sent</summary>
                  <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all">
                    {JSON.stringify(report.diagnostics, null, 2)}
                  </pre>
                </details>
              </div>
            )}

            {!ask && <ShakeToggle />}
            <Button type="submit" fullWidth disabled={sending || (include && capturing)} aria-busy={sending || undefined}>
              {sending ? "Sending…" : ask ? "Send question" : "Send report"}
            </Button>
          </form>
        </div>
      </dialog>
      {receipt && (
        <div data-report-ui="" className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md space-y-2 md:bottom-6">
          <Alert tone="success" className="shadow-lg">{receipt.text}</Alert>
          {receipt.warning && <Alert tone="warning" className="shadow-lg">{receipt.warning}</Alert>}
        </div>
      )}
    </>
  );
}
