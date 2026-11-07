import { ListSwapContext } from "@avazal/ui/lib/state/list-context";
import {
  LIST_ACTIONS,
  LIST_ACTIONS_REVEAL,
} from "@avazal/ui/lib/styles/navigation/list-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, use } from "react";

export function ListActions({
  className,
  reveal = "hover",
  ...props
}: ComponentProps<"span"> & { readonly reveal?: "hover" | "always" }) {
  const swapped = use(ListSwapContext);
  return (
    <span
      className={cn(
        LIST_ACTIONS,
        LIST_ACTIONS_REVEAL[swapped ? "swap" : reveal],
        className
      )}
      {...props}
    />
  );
}
