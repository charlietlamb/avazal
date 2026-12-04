import { cn } from "@avazal/ui/lib/utils";
import { Select as BaseSelect } from "@base-ui/react/select";

export function SelectPopup({ className, ...props }: BaseSelect.Popup.Props) {
  return (
    <BaseSelect.Portal>
      <BaseSelect.Positioner alignItemWithTrigger={false} sideOffset={4}>
        <BaseSelect.Popup
          className={cn(
            "min-w-(--anchor-width) rounded-[10px] bg-menu p-1 shadow-[inset_0_0_0_0.5px_var(--color-edge),0_8px_24px_#00000080] outline-none",
            className
          )}
          {...props}
        />
      </BaseSelect.Positioner>
    </BaseSelect.Portal>
  );
}
