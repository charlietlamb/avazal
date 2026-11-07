import {
  HEADER_BAR_SIZE,
  HeaderBarContext,
} from "@avazal/ui/lib/styles/navigation/header-bar-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { use } from "react";

export function HeaderBarTitle({
  className,
  render,
  ...props
}: useRender.ComponentProps<"h2">) {
  const size = use(HeaderBarContext);
  return useRender({
    defaultTagName: "h2",
    props: mergeProps<"h2">(
      { className: cn(HEADER_BAR_SIZE[size].title, className) },
      props
    ),
    render,
  });
}
