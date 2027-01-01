import type { ReactNode } from "react";

/* Every screen is a dark Room with a paper Sheet laid over its lower edge.
   Spare height goes to the Room only when it holds something: a photo, a code
   or a confirmation. A plain Room hugs its title. */

const PLACE = {
  bar: "/brand/place/bar.webp",
  front: "/brand/place/front-fall.webp",
  storefront: "/brand/place/storefront.webp"
} as const;

export function Room({
  photo,
  wide,
  tone,
  nav,
  className = "",
  children
}: {
  /** A Deriva place, never a product: product photos belong to their item. */
  photo?: "bar" | "welcome";
  wide?: boolean;
  tone?: "confirmed";
  /** Back, close or step, held at the top while the title sits at the bottom. */
  nav?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <header className={`c-room${photo ? ` c-room--${photo}` : ""}${tone ? ` c-room--${tone}` : ""} ${className}`}>
      {photo === "welcome" ? (
        <picture>
          <source media="(min-width: 1200px)" srcSet={PLACE.storefront} />
          <img src={PLACE.front} alt="" className="c-room__photo" />
        </picture>
      ) : photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={PLACE[photo]} alt="" className="c-room__photo" />
      ) : null}
      <div className={`c-room__in${wide ? " c-wide" : ""}`}>
        {nav ? <div className="c-room__nav">{nav}</div> : null}
        {children ? <div className="c-room__title">{children}</div> : null}
      </div>
    </header>
  );
}

export function Paper({ wide, className = "", children }: { wide?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={`c-paper ${className}`}>
      <div className={`c-paper__in${wide ? " c-wide" : ""}`}>{children}</div>
    </div>
  );
}
