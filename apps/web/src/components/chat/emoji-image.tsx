import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";

export function EmojiImage({
  name,
  url,
  jumbo,
}: {
  readonly name: string;
  readonly url: string;
  readonly jumbo: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const size = jumbo ? 32 : 16;
  if (failed) {
    return (
      <span
        aria-label={`:${name}: (image unavailable)`}
        className="inline-flex size-[1em] items-center justify-center text-[0.7em] text-ink-subtle"
        role="img"
        title={`:${name}: (image unavailable)`}
      >
        ◇
      </span>
    );
  }
  return (
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: Image load failures require an onError handler.
    <img
      alt={`:${name}:`}
      className={cn(
        "inline-block object-contain align-text-bottom",
        jumbo ? "size-8" : "size-4"
      )}
      height={size}
      onError={() => setFailed(true)}
      src={url}
      title={`:${name}:`}
      width={size}
    />
  );
}
