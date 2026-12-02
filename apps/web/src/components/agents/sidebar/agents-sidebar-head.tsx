import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { SearchIcon } from "@/components/icons/app-icons";
import { SidebarHead } from "@/components/shell/sidebar-head";

export function AgentsSidebarHead({
  filtering,
  onToggleFilter,
}: {
  readonly filtering: boolean;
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
    </SidebarHead>
  );
}
