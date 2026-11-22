import {
  TabContext,
  TabsContext,
} from "@avazal/ui/lib/styles/navigation/tabs-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { use } from "react";

export function TabsTab({
  active,
  className,
  render,
  ...props
}: useRender.ComponentProps<"button"> & { readonly active: boolean }) {
  const { look, variant } = use(TabsContext);
  const tab = props.role === "tab";
  const element = useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(
      {
        "aria-current":
          tab || variant === "segmented" || !active ? undefined : "page",
        "aria-pressed": variant === "segmented" ? active : undefined,
        "aria-selected": tab ? active : undefined,
        tabIndex: tab && !active ? -1 : undefined,
        className: cn(look.tab, active ? look.active : look.idle, className),
        type: render === undefined ? "button" : undefined,
      },
      props
    ),
    render,
  });
  return <TabContext value={active}>{element}</TabContext>;
}
