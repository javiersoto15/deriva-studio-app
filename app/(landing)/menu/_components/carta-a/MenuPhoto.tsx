import { getImageProps } from "next/image";
import { useEffect, useRef, useState } from "react";

// Mirrors `images.remotePatterns` in next.config.ts. Anything else the API
// sends (another host, SVG, a relative path) renders as a plain <img>.
const RESIZABLE = /^https:\/\/media\.derivastudio\.cl\/menu\/[\w.-]+\.(?:jpe?g|png|webp)$/i;

// Rendered width per slot, from carta-a.module.css. Browsers may round down to
// the nearest file, so `card` claims ~10% extra to stay sharp.
const SIZES = {
  thumb: "76px",
  smallThumb: "52px",
  rail: "(min-width: 1024px) 318px, 56px",
  door: "(min-width: 1024px) calc(25vw - 56px), 7vh",
  card: "(min-width: 1024px) 250px, calc(50vw - 14px)",
  offerCard: "(min-width: 1024px) 308px, calc(100vw - 72px)",
  sheet: "(min-width: 560px) 520px, calc(100vw - 40px)",
  banner: "(min-width: 1440px) 972px, (min-width: 1024px) calc(100vw - 468px), calc(100vw - 40px)"
};

// Longer than the optimizer's own 7 s limit on fetching a photo.
const STALLED_MS = 10_000;

// The copy of this photo already on screen (the tapped thumbnail or card).
function loadedCopy(src: string): string | undefined {
  return Array.from(document.images).find((el) => el.src === src && el.naturalWidth)?.currentSrc;
}

type Props = { src: string; slot: keyof typeof SIZES; className: string };

// A menu photo resized to its slot. `src` stays the original: if the resized
// file fails or stalls, dropping `srcSet` loads the original, once.
export function MenuPhoto({ src, slot, className }: Props) {
  const img = useRef<HTMLImageElement>(null);
  const [failedSrc, setFailedSrc] = useState<string>();
  const resizable = RESIZABLE.test(src);
  const resized = resizable && failedSrc !== src;
  const sizes = resized ? SIZES[slot] : undefined;
  const srcSet = resized ? getImageProps({ src, alt: "", fill: true, sizes }).props.srcSet : undefined;

  // Sheets open on a tap and need a larger file than the one on screen. Show
  // that copy underneath until the larger one arrives.
  const [preview] = useState(() => (slot === "sheet" && resizable ? loadedCopy(src) : undefined));

  useEffect(() => {
    const el = img.current;
    if (!resized || !el) return;
    // The server HTML can fail to load a photo before React listens for errors.
    if (el.complete) {
      if (!el.naturalWidth) setFailedSrc(src);
      return;
    }
    let timer: number | undefined;
    const observer = new IntersectionObserver((entries) => {
      window.clearTimeout(timer);
      if (!entries.at(-1)?.isIntersecting) return;
      timer = window.setTimeout(() => {
        if (!el.complete) setFailedSrc(src);
      }, STALLED_MS);
    });
    observer.observe(el);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [resized, src]);

  // Safari can hold the first paint while little text is visible, a web font
  // hasn't loaded and the page is still loading. Eager photos prolong that, and
  // React reveals the streamed menu only after it. Lazy ones don't hold it back.
  // Sheets only open later.
  const loading = slot === "sheet" ? undefined : "lazy";

  return (
    <img
      ref={img}
      alt=""
      loading={loading}
      className={className}
      style={preview ? { background: `url(${JSON.stringify(preview)}) center / cover` } : undefined}
      sizes={sizes}
      srcSet={srcSet}
      src={src}
      onError={resized ? () => setFailedSrc(src) : undefined}
    />
  );
}
