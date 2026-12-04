import { type ReactNode, useState } from "react";

export function ContactPhoto({
  fallback,
  size,
  src,
}: {
  readonly fallback: ReactNode;
  readonly size: number;
  readonly src: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return fallback;
  }
  return (
    /* biome-ignore lint/a11y/noNoninteractiveElementInteractions: a failed photo falls back to initials through onError */
    <img
      alt=""
      className="aspect-square size-full rounded-[inherit] object-cover"
      height={size}
      onError={() => setFailed(true)}
      src={src}
      width={size}
    />
  );
}
