import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { DotsThreeVerticalIcon } from "@phosphor-icons/react";

export interface RowAction {
  readonly danger?: boolean;
  readonly label: string;
  readonly onSelect: () => void;
}

const DANGER = "text-destructive data-highlighted:text-destructive";

const Item = ({ danger = false, label, onSelect }: RowAction) => (
  <DropdownMenuItem className={cn(danger && DANGER)} onClick={onSelect}>
    {label}
  </DropdownMenuItem>
);

export function SettingsRowMenu({
  actions,
  label,
}: {
  readonly actions: readonly RowAction[];
  readonly label: string;
}) {
  if (actions.length === 0) {
    return <span aria-hidden="true" className="size-7 shrink-0" />;
  }
  const safe = actions.filter((action) => !action.danger);
  const danger = actions.filter((action) => action.danger);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <IconButton
            aria-label={`${label} actions`}
            className="relative z-10 shrink-0"
            look="mail"
          >
            <DotsThreeVerticalIcon weight="bold" />
          </IconButton>
        }
      />
      <DropdownMenuContent align="end" className="min-w-40">
        {safe.map((action) => (
          <Item key={action.label} {...action} />
        ))}
        {safe.length > 0 && danger.length > 0 ? (
          <DropdownMenuSeparator />
        ) : null}
        {danger.map((action) => (
          <Item key={action.label} {...action} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
