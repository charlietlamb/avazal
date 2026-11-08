import {
  TabContext,
  TabsContext,
} from "@avazal/ui/lib/styles/navigation/tabs-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, use } from "react";

export function TabsCount({ className, ...props }: ComponentProps<"span">) {
  const { look } = use(TabsContext);
  const active = use(TabContext);
  return (
    <span
      className={cn(active ? look.count.active : look.count.idle, className)}
      {...props}
    />
  );
}
