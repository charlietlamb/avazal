import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { cn } from "../../lib/utils";

const SWITCH_SIZES = {
  default: {
    track: "h-4.5 w-8",
    thumb: "size-3.5 data-checked:translate-x-3.5",
  },
  compact: {
    track: "h-4.5 w-7.5",
    thumb: "size-3.5 data-checked:translate-x-3",
  },
  sm: {
    track: "h-4 w-7",
    thumb: "size-3 data-checked:translate-x-3",
  },
} as const;

export type SwitchSize = keyof typeof SWITCH_SIZES;

export function Switch({
  className,
  size = "default",
  thumbClassName,
  ...props
}: SwitchPrimitive.Root.Props & {
  readonly size?: SwitchSize;
  readonly thumbClassName?: string;
}) {
  const sizes = SWITCH_SIZES[size];
  return (
    <SwitchPrimitive.Root
      className={cn(
        "relative inline-flex shrink-0 cursor-pointer items-center rounded-full bg-line-strong p-0.5 outline-none transition-colors duration-150 ease-out focus-visible:ring-4 focus-visible:ring-ring/20 data-disabled:cursor-default data-checked:bg-ink data-disabled:opacity-50",
        sizes.track,
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "rounded-full bg-icon transition-[translate,background-color] duration-150 ease-out data-checked:bg-panel",
          sizes.thumb,
          thumbClassName
        )}
      />
    </SwitchPrimitive.Root>
  );
}
