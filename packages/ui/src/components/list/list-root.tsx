import { ListContext } from "@avazal/ui/lib/state/list-context";
import {
  LIST_DENSITY,
  type ListDensity,
} from "@avazal/ui/lib/styles/navigation/list-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, use, useMemo } from "react";

export function ListRoot({
  className,
  density = "row",
  ref,
  ...props
}: ComponentProps<"ul"> & { readonly density?: ListDensity }) {
  const list = use(ListContext);
  const value = useMemo(
    () => ({ ...list, state: { ...list.state, density } }),
    [list, density]
  );
  return (
    <ListContext value={value}>
      <ul
        className={cn(LIST_DENSITY[density].list, className)}
        ref={ref ?? list.meta.listRef}
        {...props}
      />
    </ListContext>
  );
}
