import { cn } from "@avazal/ui/lib/utils";
import { Menu as BaseMenu } from "@base-ui/react/menu";

export function MenuPopup({ className, ...props }: BaseMenu.Popup.Props) {
  return (
    <BaseMenu.Portal>
      <BaseMenu.Positioner align="end" sideOffset={4}>
        <BaseMenu.Popup
          className={cn(
            "min-w-36 rounded-[10px] bg-menu p-1 shadow-[inset_0_0_0_0.5px_var(--color-edge),0_8px_24px_#00000080] outline-none",
            className
          )}
          {...props}
        />
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  );
}
