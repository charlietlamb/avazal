import {
  TABS_LOOK,
  TabsContext,
  type TabsLook,
  type TabsSize,
  type TabsVariant,
} from "@avazal/ui/lib/styles/navigation/tabs-styles";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

type TabsRootProps<Variant extends TabsVariant> =
  useRender.ComponentProps<"nav"> & {
    readonly size: TabsSize<Variant>;
    readonly variant: Variant;
  };

export function TabsRoot<Variant extends TabsVariant>({
  className,
  render,
  size,
  variant,
  ...props
}: TabsRootProps<Variant>) {
  const looks: Readonly<Record<string, TabsLook>> = TABS_LOOK[variant];
  const look = looks[size as string];
  const element = useRender({
    defaultTagName: variant === "segmented" ? "fieldset" : "nav",
    props: mergeProps<"nav">({ className: cn(look.list, className) }, props),
    render,
  });
  return <TabsContext value={{ look, variant }}>{element}</TabsContext>;
}
