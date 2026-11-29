import {
  DropdownMenuGroup,
  DropdownMenuItem,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { TABS_LOOK } from "@avazal/ui/lib/styles/navigation/tabs-styles";
import { cn } from "@avazal/ui/lib/utils";
import { ROUTE_MODES, type RouteMode } from "@/triggers/trigger-routes";

const SEGMENTED = TABS_LOOK.segmented.md;

const MODE_LABEL: Readonly<Record<RouteMode, string>> = {
  draft: "Draft",
  post: "Post",
};

export function ChannelRouteRow({
  mode,
  name,
  onPick,
}: {
  readonly mode: RouteMode | null;
  readonly name: string;
  readonly onPick: (mode: RouteMode) => void;
}) {
  return (
    <DropdownMenuGroup
      aria-label={`#${name}`}
      className="flex h-8 shrink-0 items-center gap-2 rounded-control pr-1 pl-2 has-data-highlighted:bg-menu-selected"
    >
      <span className="min-w-0 flex-1 truncate text-ink-menu text-label leading-4.5">
        #{name}
      </span>
      <span className={cn(SEGMENTED.list, "h-6 shrink-0")}>
        {ROUTE_MODES.map((option) => (
          <DropdownMenuItem
            aria-label={`${MODE_LABEL[option]} in #${name}`}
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
            {MODE_LABEL[option]}
          </DropdownMenuItem>
        ))}
      </span>
    </DropdownMenuGroup>
  );
}
