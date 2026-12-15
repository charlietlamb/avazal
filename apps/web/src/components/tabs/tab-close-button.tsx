import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { CloseIcon } from "@/components/icons/app-icons";

export function TabCloseButton({
  className,
  ...props
}: Pick<ComponentProps<"button">, "className" | "onClick"> & {
  readonly "aria-label": string;
  readonly "data-tab-close"?: "";
}) {
  return (
    <button
      {...props}
      className={cn(
        "absolute inset-0 items-center justify-center rounded-tile text-ink-muted hover:bg-alpha-8 hover:text-ink",
        className
      )}
      type="button"
    >
      <CloseIcon />
    </button>
  );
}
