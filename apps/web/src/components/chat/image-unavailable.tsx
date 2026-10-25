import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
import { ImageBrokenIcon } from "@phosphor-icons/react";

const LABEL = "Image unavailable";

export function ImageUnavailable({
  className,
  compact = false,
  onRetry,
}: {
  readonly className?: string;
  readonly compact?: boolean;
  readonly onRetry?: () => void;
}) {
  if (compact) {
    return (
      <span
        aria-label={LABEL}
        className={cn(
          "flex size-full items-center justify-center bg-raised text-icon",
          className
        )}
        data-image-unavailable=""
        role="img"
      >
        <ImageBrokenIcon className="size-4" />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "flex size-full flex-col items-center justify-center gap-1.5 bg-raised",
        className
      )}
      data-image-unavailable=""
    >
      <ImageBrokenIcon aria-hidden className="size-4 text-icon" />
      <span className="text-ink-faint text-xs">{LABEL}</span>
      {onRetry === undefined ? null : (
        <Button onClick={onRetry} size="mail-sm" type="button" variant="line">
          Try again
        </Button>
      )}
    </span>
  );
}
