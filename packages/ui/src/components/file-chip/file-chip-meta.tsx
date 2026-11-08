import {
  FILE_CHIP_META,
  FileChipContext,
} from "@avazal/ui/lib/styles/file-chip-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, use } from "react";

export function FileChipMeta({ className, ...props }: ComponentProps<"span">) {
  const state = use(FileChipContext);
  return <span className={cn(FILE_CHIP_META[state], className)} {...props} />;
}
