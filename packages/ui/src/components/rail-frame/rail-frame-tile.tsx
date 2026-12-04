import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

const TILE =
  "relative flex size-8 items-center justify-center rounded-control text-ink-faint outline-none transition-colors hover:bg-alpha-4 hover:text-ink-secondary";

const ACTIVE_TILE = "bg-alpha-8 text-ink hover:bg-alpha-8 hover:text-ink";

export function RailFrameTile({
  active,
  className,
  render,
  ...props
}: useRender.ComponentProps<"a"> & { readonly active: boolean }) {
  return useRender({
    defaultTagName: "a",
    props: mergeProps<"a">(
      {
        "aria-current": active ? "page" : undefined,
        className: cn(TILE, FOCUS_RING, active && ACTIVE_TILE, className),
      },
      props
    ),
    render,
  });
}
