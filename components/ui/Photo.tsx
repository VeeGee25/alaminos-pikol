import { cn } from "@/lib/cn";
import type { SitePhoto } from "@/lib/photos";

/**
 * Pre-sized local photo that fills its (relative) parent. Images are already
 * web-optimized WebP, so a plain <img> is enough (no image optimizer needed).
 */
export function Photo({
  photo,
  className,
  priority = false,
  decorative = false,
  sizes,
}: {
  photo: SitePhoto;
  className?: string;
  priority?: boolean;
  /** When the photo is purely decorative (e.g. behind text), hide it from screen readers. */
  decorative?: boolean;
  sizes?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- pre-optimized static WebP
    <img
      src={photo.src}
      alt={decorative ? "" : photo.alt}
      width={photo.width}
      height={photo.height}
      sizes={sizes}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={cn("absolute inset-0 h-full w-full object-cover", className)}
    />
  );
}
