import { useChatPlacesSource } from "@/command-menu/sources/use-chat-places-source";
import { useFilePlacesSource } from "@/command-menu/sources/use-file-places-source";
import { useGlobalCommandSource } from "@/command-menu/sources/use-global-command-source";
import { useMailPlacesSource } from "@/command-menu/sources/use-mail-places-source";
import { useObjectPlacesSource } from "@/command-menu/sources/use-object-places-source";
import { useRecentPlacesSource } from "@/command-menu/sources/use-recent-places-source";
import { useCommandMenuKey } from "@/command-menu/use-command-menu-key";
import { CommandMenuHost } from "@/components/shell/command-menu/command-menu-host";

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
