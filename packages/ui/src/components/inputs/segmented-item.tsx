import { FOCUS_RING_INSET } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { Radio } from "@base-ui/react/radio";

export function SegmentedItem({ className, ...props }: Radio.Root.Props) {
  return (
    <Radio.Root
      className={cn(
        "flex items-center justify-center rounded-item font-medium text-ink-muted outline-none data-checked:text-ink data-disabled:opacity-45",
        FOCUS_RING_INSET,
        className
      )}
      data-slot="segmented-item"
      {...props}
    />
  );
}
