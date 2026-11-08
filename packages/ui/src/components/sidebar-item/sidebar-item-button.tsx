import { SidebarItemSelection } from "@avazal/ui/lib/state/sidebar-item-selection";
import { SIDEBAR_ITEM } from "@avazal/ui/lib/styles/navigation/list-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { use } from "react";

const MENU_BUTTON =
  "peer/menu-button group/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-xs ring-sidebar-ring outline-hidden transition-[width,height,padding] group-has-data-[sidebar=menu-action]/menu-item:pr-8 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-open:hover:bg-sidebar-accent data-open:hover:text-sidebar-accent-foreground data-active:bg-sidebar-accent data-active:font-medium data-active:text-sidebar-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&>span:last-child]:truncate hover:bg-sidebar-accent hover:text-sidebar-accent-foreground h-8 text-xs";

export function SidebarItemButton({
  active = false,
  className,
  render,
  ...props
}: useRender.ComponentProps<"button"> & {
  readonly active?: boolean;
}) {
  const selectable = use(SidebarItemSelection);
  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(
      { className: cn(MENU_BUTTON, SIDEBAR_ITEM, className) },
      props
    ),
    render,
    state: {
      slot: "sidebar-menu-button",
      sidebar: "menu-button",
      size: "default",
      active: active && selectable,
    },
  });
}
