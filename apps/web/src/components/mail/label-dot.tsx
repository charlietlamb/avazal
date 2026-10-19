import type { LabelColor } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { LABEL_COLORS } from "@/mail/label-colors";

export function LabelDot({
  color,
  className,
}: {
  readonly color: LabelColor;
  readonly className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-[7px] shrink-0 rounded-full",
        LABEL_COLORS[color].fill,
        className
      )}
    />
  );
}
