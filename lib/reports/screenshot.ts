import { shrinkImage } from "@/lib/shrink-image";
import { MAX_SCREENSHOT_BYTES } from "./schema";

/**
 * The copy is drawn unscrolled, which leaves sticky and fixed elements (the
 * header, the tab bar) in the wrong place. Note on each how far its copy has to
 * move. Returns a function that removes the notes.
 */
function markPinned(): () => void {
  const marked: HTMLElement[] = [];
  for (const el of document.body.querySelectorAll<HTMLElement>("*")) {
    const { position } = getComputedStyle(el);
    let x = window.scrollX;
    let y = window.scrollY;
    if (position === "sticky") {
      // How far it sits from where it would be if it didn't stick.
      const stuck = el.getBoundingClientRect();
      const inline = el.style.cssText;
      el.style.position = "static";
      const rest = el.getBoundingClientRect();
      el.style.cssText = inline;
      x = stuck.x - rest.x;
      y = stuck.y - rest.y;
    } else if (position !== "fixed") continue;
    if (!x && !y) continue;
    el.dataset.shotShift = `${x}px ${y}px`;
    marked.push(el);
  }
  return () => marked.forEach((el) => delete el.dataset.shotShift);
}

/**
 * A picture of the visible part of the page, redrawn from the DOM (browsers
 * don't allow real screenshots). Null if this browser can't do it.
 */
export async function capturePage(): Promise<File | null> {
  let unmark = () => {};
  try {
    const { domToBlob } = await import("modern-screenshot");
    unmark = markPinned();
    const blob = await domToBlob(document.body, {
      width: window.innerWidth,
      height: window.innerHeight,
      scale: Math.min(1, 1200 / Math.max(window.innerWidth, window.innerHeight)),
      type: "image/jpeg",
      quality: 0.8,
      backgroundColor: getComputedStyle(document.body).backgroundColor,
      // Shift the page so what's on screen lands in the picture.
      // The margin reset matters: without it the copy gets the browser default of 8px.
      style: { margin: "0", transform: `translate(${-window.scrollX}px, ${-window.scrollY}px)`, transformOrigin: "top left" },
      filter: (node) => !(node instanceof HTMLElement && node.dataset.reportUi !== undefined),
      timeout: 5000,
      onCloneEachNode: (node) => {
        if (node instanceof HTMLElement && node.dataset.shotShift) node.style.translate = node.dataset.shotShift;
      },
    });
    return await fitScreenshot(new File([blob], "screenshot.jpg", { type: "image/jpeg" }));
  } catch {
    return null;
  } finally {
    unmark();
  }
}

/** Shrink an image until it can be sent, or null if it can't be. */
export async function fitScreenshot(file: File): Promise<File | null> {
  for (const [maxDimension, quality] of [
    [1600, 0.8],
    [1200, 0.7],
    [900, 0.6],
  ]) {
    const small = await shrinkImage(file, { maxDimension, quality, above: MAX_SCREENSHOT_BYTES });
    if (small.size <= MAX_SCREENSHOT_BYTES && ["image/jpeg", "image/png", "image/webp"].includes(small.type)) {
      return small;
    }
  }
  return null;
}
