import { FILE_CHIP_REMOVE } from "@avazal/ui/lib/styles/file-chip-styles";
import { cn } from "@avazal/ui/lib/utils";
import { XIcon } from "@phosphor-icons/react";
import type { ComponentProps } from "react";

export function FileChipRemove({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      className={cn(FILE_CHIP_REMOVE, className)}
      type="button"
      {...props}
    >
      <XIcon weight="bold" />
    </button>
  );
}
