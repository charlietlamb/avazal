import { CheckIcon } from "@avazal/ui/components/icons/menu-icons";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ICON, MENU_ITEM } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";

export function ChoiceItem({
  checked,
  label,
  muted = false,
  note,
  onPick,
}: {
  readonly checked: boolean;
  readonly label: string;
  readonly muted?: boolean;
  readonly note?: string;
  readonly onPick: () => void;
}) {
  return (
    <DropdownMenuItem
      className={cn(MENU_ITEM, checked && "bg-chip text-ink")}
      onClick={onPick}
    >
      <span className="flex w-3.5 shrink-0 justify-center">
        {checked ? <CheckIcon className={MENU_ICON} /> : null}
      </span>
      <span className={cn("flex-1 truncate", muted && "text-ink-faint")}>
        {label}
      </span>
      {note === undefined ? null : (
        <span className="text-2xs text-ink-subtle tabular-nums leading-5">
          {note}
        </span>
      )}
    </DropdownMenuItem>
  );
}
