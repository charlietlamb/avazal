import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { PlusIcon } from "@/components/icons/app-icons";
import { RailTooltip } from "@/components/shell/rail/rail-tooltip";

export function RailPlusButton({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <RailTooltip
      content={label}
      trigger={
        <button
          aria-label={label}
          className={cn(
            "flex size-7 items-center justify-center rounded-full bg-chip text-icon outline-none hover:text-ink",
            FOCUS_RING
          )}
          onClick={onClick}
          type="button"
        >
          <PlusIcon className="size-3.5" />
        </button>
      }
    />
  );
}
