import { useCommandMenuKey } from "@/command-menu/use-command-menu-key";
import { useGlobalCommandSource } from "@/command-menu/use-global-command-source";
import { useRecentPlacesSource } from "@/command-menu/use-recent-places-source";
import { useRecordRecentPlace } from "@/command-menu/use-record-recent-place";
import { CommandMenuHost } from "@/components/shell/command-menu-host";

export function AppCommandMenu() {
  useCommandMenuKey();
  useGlobalCommandSource();
  useRecentPlacesSource();
  useRecordRecentPlace();
  return <CommandMenuHost />;
}
