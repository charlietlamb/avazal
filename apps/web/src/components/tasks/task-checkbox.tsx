import { cn } from "@avazal/ui/lib/utils";
import { TickIcon } from "@/components/chat/surfaces/surface-icons";

export function TaskCheckbox({ checked }: { readonly checked: boolean }) {
  return (
    <span
      className={cn(
        "flex size-3.5 shrink-0 items-center justify-center rounded-sm",
        checked ? "bg-ink text-panel" : "inset-ring-[1.5px] inset-ring-edge"
      )}
    >
      {checked ? <TickIcon /> : null}
    </span>
  );
}
