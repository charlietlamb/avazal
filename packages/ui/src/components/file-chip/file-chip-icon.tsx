import {
  FILE_CHIP_ICON,
  FileChipContext,
} from "@avazal/ui/lib/styles/file-chip-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { use } from "react";

export function FileChipIcon({
  className,
  render,
  ...props
}: useRender.ComponentProps<"svg">) {
  const state = use(FileChipContext);
  return useRender({
    defaultTagName: "svg",
    props: mergeProps<"svg">(
      { className: cn(FILE_CHIP_ICON[state], className) },
      props
    ),
    render,
  });
}
