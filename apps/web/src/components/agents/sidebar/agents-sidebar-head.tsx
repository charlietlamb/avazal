import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { ComposeIcon, SearchIcon } from "@/components/icons/app-icons";
import { SidebarHead } from "@/components/shell/sidebar-head";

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
    <SidebarHead title="Agents">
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
    </SidebarHead>
  );
}
