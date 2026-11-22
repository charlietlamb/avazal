import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { ComposeIcon, SearchIcon } from "@/components/icons/app-icons";

export function AgentsSidebarHead({
  canStart,
  filtering,
  onNewRun,
  onToggleFilter,
}: {
  readonly canStart: boolean;
  readonly filtering: boolean;
  readonly onNewRun: () => void;
  readonly onToggleFilter: () => void;
}) {
  return (
    <div className="titlebar flex h-11 shrink-0 items-center gap-1 px-2">
      <h1 className="min-w-0 flex-1 truncate pl-2 font-semibold text-ink text-label">
        Agents
      </h1>
      <IconButton
        aria-label="Filter runs"
        aria-pressed={filtering}
        className="[&_svg]:size-4"
        look="header"
        onClick={onToggleFilter}
      >
        <SearchIcon />
      </IconButton>
      <IconButton
        aria-label="New run"
        className="[&_svg]:size-4"
        disabled={!canStart}
        look="header"
        onClick={onNewRun}
      >
        <ComposeIcon />
      </IconButton>
    </div>
  );
}
