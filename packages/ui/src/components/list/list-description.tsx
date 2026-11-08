import { ListContext } from "@avazal/ui/lib/state/list-context";
import { LIST_DENSITY } from "@avazal/ui/lib/styles/navigation/list-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, use } from "react";

export function ListDescription({
  className,
  ...props
}: ComponentProps<"span">) {
  const { state } = use(ListContext);
  return (
    <span
      className={cn(LIST_DENSITY[state.density].description, className)}
      {...props}
    />
  );
}
