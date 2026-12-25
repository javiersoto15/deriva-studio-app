import { getImageProps } from "next/image";
import { useEffect, useRef, useState } from "react";

// Mirrors `images.remotePatterns` in next.config.ts. Anything else the API
// sends (another host, SVG, a relative path) renders as a plain <img>.
const RESIZABLE = /^https:\/\/media\.derivastudio\.cl\/menu\/[\w./-]+\.(?:jpe?g|png|webp)$/i;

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

type Props = { src: string; slot: keyof typeof SIZES; className: string; loading?: "lazy" };

// A menu photo resized to its slot. `src` stays the original: if the resized
// file fails, dropping `srcSet` loads the original, once.
export function MenuPhoto({ src, slot, className, loading }: Props) {
  const img = useRef<HTMLImageElement>(null);
  const [failedSrc, setFailedSrc] = useState<string>();
  const resized = failedSrc !== src && RESIZABLE.test(src);
  const sizes = resized ? SIZES[slot] : undefined;
  const srcSet = resized ? getImageProps({ src, alt: "", fill: true, sizes }).props.srcSet : undefined;

  // The server HTML can fail to load a photo before React listens for errors.
  useEffect(() => {
    if (resized && img.current?.complete && !img.current.naturalWidth) setFailedSrc(src);
  }, [resized, src]);

  return (
    <img
      ref={img}
      alt=""
      loading={loading}
      className={className}
      sizes={sizes}
      srcSet={srcSet}
      src={src}
      onError={resized ? () => setFailedSrc(src) : undefined}
    />
  );
}
