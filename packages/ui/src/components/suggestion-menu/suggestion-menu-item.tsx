import { MENU_ITEM } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

const scrollIntoNearest = (element: HTMLElement | null) =>
  element?.scrollIntoView({ block: "nearest" });

export function SuggestionMenuItem({
  className,
  highlighted,
  onChoose,
  onHighlight,
  ...props
}: Omit<ComponentProps<"div">, "onMouseDown" | "onMouseMove"> & {
  readonly highlighted: boolean;
  readonly onChoose: () => void;
  readonly onHighlight: () => void;
}) {
  return (
    <div
      aria-selected={highlighted}
      className={cn("group/suggestion shrink-0", MENU_ITEM, className)}
      data-highlighted={highlighted ? "" : undefined}
      onMouseDown={(event) => {
        event.preventDefault();
        onChoose();
      }}
      onMouseMove={onHighlight}
      ref={highlighted ? scrollIntoNearest : undefined}
      role="option"
      tabIndex={-1}
      {...props}
    />
  );
}
