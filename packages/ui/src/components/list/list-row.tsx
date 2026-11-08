import { ListContext } from "@avazal/ui/lib/state/list-context";
import {
  LIST_DENSITY,
  LIST_ROW_BASE,
} from "@avazal/ui/lib/styles/navigation/list-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { use, useSyncExternalStore } from "react";

export function ListRow({
  className,
  ref,
  render,
  selected = false,
  value,
  ...props
}: useRender.ComponentProps<"li"> & {
  readonly selected?: boolean;
  readonly value?: string;
}) {
  const { actions, state } = use(ListContext);
  const isCursor = () => value !== undefined && state.cursor.get() === value;
  const cursor = useSyncExternalStore(
    state.cursor.subscribe,
    isCursor,
    isCursor
  );
  return useRender({
    defaultTagName: "li",
    ref,
    render,
    props: mergeProps(
      {
        className: cn(
          LIST_ROW_BASE,
          LIST_DENSITY[state.density].row,
          className
        ),
        "data-cursor": cursor ? "" : undefined,
        "data-list-row": value,
        "data-selected": selected ? "true" : undefined,
        onFocus:
          value === undefined ? undefined : () => actions.setCursor(value),
      },
      props
    ),
  });
}
