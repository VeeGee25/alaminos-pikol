"use client";

import { useRef, useState } from "react";

/** A screenshot that opens large on the page, so an installed app is never left. */
export function ScreenshotPreview({ url, name }: { url: string; name: string }) {
  // Each live refresh signs a new link. Keeping the first saves downloading the
  // picture again; when it expires, the newest one takes over.
  const [src, setSrc] = useState(url);
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  const onError = () => {
    if (src !== url) setSrc(url);
    else setFailed(true);
  };

  if (failed) return <p className="text-sm text-muted">Screenshot couldn&apos;t load. Refresh to try again.</p>;

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`View screenshot: ${name}`}
        onClick={() => dialog.current?.showModal()}
        className="block w-full max-w-xs overflow-hidden rounded-xl border border-border text-left hover:border-primary"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
        <img src={src} alt="" onError={onError} className="h-56 w-full object-cover object-top" />
        <span className="block border-t border-border px-3 py-2 text-sm font-semibold text-primary">View screenshot</span>
      </button>
      <dialog
        ref={dialog}
        aria-label={`Screenshot: ${name}`}
        // A tap on the picture or outside it closes the preview, as do Esc and the back gesture.
        onClick={() => dialog.current?.close()}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] rounded-card border border-border bg-surface p-3 text-text shadow-lg backdrop:bg-text/60 open:block"
      >
        {/* A button, so keyboards and screen readers have a way to close too. */}
        <button type="button" aria-label="Close screenshot" className="block w-full cursor-zoom-out rounded-lg">
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
          <img src={src} alt="Screenshot of the problem" loading="lazy" className="mx-auto h-auto max-w-full rounded-lg" />
        </button>
      </dialog>
    </>
  );
}
