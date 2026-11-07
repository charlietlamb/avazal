import { FILE_CHIP_NAME } from "@avazal/ui/lib/styles/file-chip-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function FileChipName({ className, ...props }: ComponentProps<"span">) {
  return <span className={cn(FILE_CHIP_NAME, className)} {...props} />;
}
