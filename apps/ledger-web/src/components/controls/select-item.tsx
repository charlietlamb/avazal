import { cn } from "@avazal/ui/lib/utils";
import { Select as BaseSelect } from "@base-ui/react/select";

export function SelectItem({
  className,
  children,
  ...props
}: BaseSelect.Item.Props) {
  return (
    <BaseSelect.Item
      className={cn(
        "flex h-7 cursor-default items-center rounded-md px-2 text-ink-menu text-label/4.5 outline-none data-highlighted:bg-menu-selected",
        className
      )}
      {...props}
    >
      <BaseSelect.ItemText>{children}</BaseSelect.ItemText>
    </BaseSelect.Item>
  );
}
