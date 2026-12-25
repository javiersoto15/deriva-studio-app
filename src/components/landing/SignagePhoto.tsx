import { TRY_FIRST } from "../../lib/picture-fallback";

type SignagePhotoProps = {
  /** Full-size original; the only file used when there is no `avif`. */
  src: string;
  /** Small copy of the same photo for browsers that decode AVIF. */
  avif?: string;
  alt?: string;
  className?: string;
};

export function SignagePhoto({ src, avif, alt = "", className }: SignagePhotoProps) {
  // eslint-disable-next-line @next/next/no-img-element -- CDN signage photo
  const img = <img className={className} src={src} alt={alt} aria-hidden={alt ? undefined : true} />;
  if (!avif) return img;
  // display: contents / none keep the wrapper out of the flex layouts around it.
  return (
    <picture style={{ display: "contents" }}>
      <source type="image/avif" srcSet={avif} style={{ display: "none" }} {...TRY_FIRST} />
      {img}
    </picture>
  );
}
