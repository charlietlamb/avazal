import {
  DropdownMenuGroup,
  DropdownMenuItem,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { TABS_LOOK } from "@avazal/ui/lib/styles/navigation/tabs-styles";
import { cn } from "@avazal/ui/lib/utils";

const SEGMENTED = TABS_LOOK.segmented.md;

export function RouteModeRow<Mode extends string>({
  labels,
  mode,
  modes,
  name,
  onPick,
}: {
  readonly labels: Readonly<Record<Mode, string>>;
  readonly mode: Mode | null;
  readonly modes: readonly Mode[];
  readonly name: string;
  readonly onPick: (mode: Mode) => void;
}) {
  return (
    <DropdownMenuGroup
      aria-label={name}
      className="flex h-8 shrink-0 items-center gap-2 rounded-control pr-1 pl-2 has-data-highlighted:bg-menu-selected"
    >
      <span className="min-w-0 flex-1 truncate text-ink-menu text-label leading-4.5">
        {name}
      </span>
      <span className={cn(SEGMENTED.list, "h-6 shrink-0")}>
        {modes.map((option) => (
          <DropdownMenuItem
            aria-label={`${labels[option]} in ${name}`}
            className={cn(
              SEGMENTED.tab,
              "h-5 w-auto gap-0 px-2 text-xs data-highlighted:bg-transparent",
              option === mode
                ? cn(SEGMENTED.active, "data-highlighted:bg-panel")
                : cn(SEGMENTED.idle, "data-highlighted:text-ink")
            )}
            key={option}
            onClick={() => onPick(option)}
          >
            {labels[option]}
          </DropdownMenuItem>
        ))}
      </span>
    </DropdownMenuGroup>
  );
}
