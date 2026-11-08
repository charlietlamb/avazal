import { FILE_CHIP_BODY } from "@avazal/ui/lib/styles/file-chip-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

export function FileChipBody({
  className,
  render,
  ...props
}: useRender.ComponentProps<"span">) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      { className: cn(FILE_CHIP_BODY, className) },
      props
    ),
    render,
  });
}
