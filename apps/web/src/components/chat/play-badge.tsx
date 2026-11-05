import { cn } from "@avazal/ui/lib/utils";
import { PlayIcon } from "@phosphor-icons/react";

const SIZES = {
  md: { badge: "size-12", glyph: "size-4.5" },
  sm: { badge: "size-6", glyph: "size-3" },
} as const;

export function PlayBadge({
  size = "md",
}: {
  readonly size?: keyof typeof SIZES;
}) {
  return (
    <span className="absolute inset-0 flex items-center justify-center">
      <span
        className={cn(
          "flex items-center justify-center rounded-full bg-media-scrim text-media-ink ring-1 ring-edge ring-inset",
          SIZES[size].badge
        )}
      >
        <PlayIcon
          className={cn("translate-x-px", SIZES[size].glyph)}
          weight="fill"
        />
      </span>
    </span>
  );
}
