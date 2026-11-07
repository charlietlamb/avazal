import {
  FILE_CHIP_ROOT,
  FILE_CHIP_STATE,
  FileChipContext,
  type FileChipState,
} from "@avazal/ui/lib/styles/file-chip-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function FileChipRoot({
  className,
  state = "ready",
  ...props
}: ComponentProps<"span"> & { readonly state?: FileChipState }) {
  return (
    <FileChipContext value={state}>
      <span
        className={cn(FILE_CHIP_ROOT, FILE_CHIP_STATE[state], className)}
        data-file-chip=""
        data-state={state}
        {...props}
      />
    </FileChipContext>
  );
}
