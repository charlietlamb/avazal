import { Switch } from "@avazal/ui/components/inputs/switch";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { BESIDE_MENU_OFFSET } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";

export function ActiveRow({
  away,
  onChange,
  provider,
}: {
  readonly away: boolean;
  readonly onChange: (away: boolean) => void;
  readonly provider: string | null;
}) {
  const row = (
    <DropdownMenuItem
      aria-checked={!away}
      closeOnClick={false}
      onClick={() => onChange(!away)}
      role="menuitemcheckbox"
    >
      <span className="flex size-3.75 shrink-0 items-center justify-center">
        <span
          className={cn(
            "size-1.75 rounded-full",
            away ? "ring-[1.3px] ring-ink-faint ring-inset" : "bg-presence"
          )}
        />
      </span>
      <span className={cn("flex-1", away && "text-ink-faint")}>Active</span>
      <Switch
        aria-hidden
        checked={!away}
        className="pointer-events-none"
        size="sm"
        tabIndex={-1}
        thumbClassName="data-checked:bg-menu"
      />
    </DropdownMenuItem>
  );
  if (!away) {
    return row;
  }
  return (
    <Tooltip>
      <TooltipTrigger render={row} />
      <TooltipContent
        align="start"
        className="w-59 max-w-none flex-col items-start gap-0.5 py-2"
        side="right"
        sideOffset={BESIDE_MENU_OFFSET}
      >
        {provider === null ? "Away" : `Away in ${provider}`}
        <span className="font-normal text-ink-muted">
          Turn on to show as active. You stay away until you do.
        </span>
      </TooltipContent>
    </Tooltip>
  );
}
