import type { ViewableKind } from "@avazal/schema/refs/viewable";
import { cn } from "@avazal/ui/lib/utils";
import { VIEWABLE_KINDS } from "@/viewables/viewable-kinds";

const SIZES = {
  xs: "size-5 rounded-tile shadow-none [&_svg]:size-3",
  sm: "size-6 rounded-md [&_svg]:size-3.5",
  md: "size-8 rounded-md [&_svg]:size-4",
} as const;

/* Paper V0: the kind tile every viewable leads with, in headers and cards. */
export function ViewableTile({
  kind,
  size = "sm",
}: {
  readonly kind: ViewableKind;
  readonly size?: keyof typeof SIZES;
}) {
  const { icon: Icon } = VIEWABLE_KINDS[kind];
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center bg-alpha-4 text-icon shadow-line",
        SIZES[size]
      )}
    >
      <Icon weight="bold" />
    </span>
  );
}
