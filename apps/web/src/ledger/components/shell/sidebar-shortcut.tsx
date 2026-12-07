import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { SIDEBAR_KEYS } from "@/ledger/components/shell/sidebar-toggle";
import { useKeyMap } from "@/ledger/lib/use-key-map";

export function SidebarShortcut(): null {
  const { toggleSidebar } = useSidebar();
  useKeyMap({ [SIDEBAR_KEYS]: toggleSidebar });
  return null;
}
