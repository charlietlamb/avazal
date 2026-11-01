import { useChatPlacesSource } from "@/command-menu/use-chat-places-source";
import { useCommandMenuKey } from "@/command-menu/use-command-menu-key";
import { useFilePlacesSource } from "@/command-menu/use-file-places-source";
import { useGlobalCommandSource } from "@/command-menu/use-global-command-source";
import { useMailPlacesSource } from "@/command-menu/use-mail-places-source";
import { useObjectPlacesSource } from "@/command-menu/use-object-places-source";
import { useRecentPlacesSource } from "@/command-menu/use-recent-places-source";
import { CommandMenuHost } from "@/components/shell/command-menu-host";

export function AppCommandMenu() {
  useCommandMenuKey();
  useGlobalCommandSource();
  useRecentPlacesSource();
  useChatPlacesSource();
  useMailPlacesSource();
  useFilePlacesSource();
  useObjectPlacesSource();
  return <CommandMenuHost />;
}
