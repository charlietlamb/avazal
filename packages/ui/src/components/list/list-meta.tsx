import { ListSwapContext } from "@avazal/ui/lib/state/list-context";
import { LIST_META_YIELD } from "@avazal/ui/lib/styles/navigation/list-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, use } from "react";

export function ListMeta({ className, ...props }: ComponentProps<"span">) {
  const swapped = use(ListSwapContext);
  return (
    <span
      className={cn(
        "shrink-0 truncate text-right text-ink-subtle text-xs tabular-nums leading-4",
        swapped && LIST_META_YIELD,
        className
      )}
      {...props}
    />
  );
}
