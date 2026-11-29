import {
  DropdownMenuGroup,
  DropdownMenuItem,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { ROUTE_MODES, type RouteMode } from "@/triggers/trigger-routes";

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
      <span className="flex shrink-0 items-center gap-0.5 rounded-[7px] bg-chip p-0.5">
        {ROUTE_MODES.map((option) => (
          <DropdownMenuItem
            aria-label={`${MODE_LABEL[option]} in #${name}`}
            className={cn(
              "h-5 w-auto gap-0 rounded-[5px] px-2 font-medium text-ink-muted text-xs leading-4 data-highlighted:bg-transparent data-highlighted:text-ink",
              option === mode &&
                "bg-panel text-ink shadow-[0_0_0_0.5px_var(--color-line-strong)] data-highlighted:bg-panel"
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
