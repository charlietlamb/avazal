import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { undoLatest } from "@avazal/ui/lib/notifications/panel-toasts";
import { SIDEBAR_KEYS } from "@/ledger/components/shell/sidebar-toggle";
import { useKeyMap } from "@/ledger/lib/use-key-map";

export function DashboardShortcuts(): null {
  const { toggleSidebar } = useSidebar();
  useKeyMap({ [SIDEBAR_KEYS]: toggleSidebar, z: undoLatest });
  return null;
}
