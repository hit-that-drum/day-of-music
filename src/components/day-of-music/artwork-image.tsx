// artwork-image.tsx — the real-artwork <img> inside a Cover. A picture that
// fails to load is asked for once more, then gives way to the typographic tile
// (`fallback`), so a dropped request never leaves a broken box on the board or
// in an exported poster. Its own client component so that Cover stays usable
// from the server-rendered share pages.

"use client";

import { useState, type ReactNode } from "react";

type ArtworkImageProps = {
  src: string;
  srcSet?: string;
  sizes?: string;
  alt: string;
  /** Shows behind the picture until it has loaded. */
  background: string;
  fallback: ReactNode;
};

/** `src` under a URL the browser hasn't already recorded a failure for (Apple's
 *  image CDN ignores the query); null when asking again can't help. */
function retryUrl(src: string): string | null {
  if (!/^https?:/.test(src)) return null;
  return `${src}${src.includes("?") ? "&" : "?"}retry=1`;
}

export function ArtworkImage({
  src,
  srcSet,
  sizes,
  alt,
  background,
  fallback,
}: ArtworkImageProps) {
  // Which src failed, and how often — so new artwork starts with a clean slate.
  const [failure, setFailure] = useState({ src, count: 0 });
  const count = failure.src === src ? failure.count : 0;
  const retry = retryUrl(src);

  if (count > (retry ? 1 : 0)) return fallback;

  const retrying = count > 0 && retry !== null;
  const fail = () => setFailure({ src, count: count + 1 });

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={count}
      // On a server-rendered page the error can fire before React attaches
      // onError; a finished image with no pixels is that same failure.
      ref={(img) => {
        if (img?.complete && img.currentSrc && !img.naturalWidth) fail();
      }}
      src={retrying ? retry : src}
      srcSet={retrying ? undefined : srcSet}
      sizes={retrying ? undefined : sizes}
      alt={alt}
      // anonymous CORS lets save-card.ts draw the picture on its canvas
      crossOrigin="anonymous"
      onError={fail}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        objectFit: "cover",
        display: "block",
        background,
      }}
    />
  );
}
