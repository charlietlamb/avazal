import { DropdownMenuItem } from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { MENU_ICON, MENU_ITEM } from "@/components/mail/floating-menu";
import { CheckIcon } from "@/components/mail/nav-icons";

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
