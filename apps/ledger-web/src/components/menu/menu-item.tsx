import { cn } from "@avazal/ui/lib/utils";
import { Menu as BaseMenu } from "@base-ui/react/menu";

export function MenuItem({ className, ...props }: BaseMenu.Item.Props) {
  return (
    <BaseMenu.Item
      className={cn(
        "flex h-7 cursor-default items-center rounded-md px-2 text-ink-menu text-label/4.5 outline-none data-highlighted:bg-menu-selected",
        className
      )}
      {...props}
    />
  );
}
