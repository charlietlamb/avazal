import { useCommandMenuKey } from "@/command-menu/use-command-menu-key";
import { useGlobalCommandSource } from "@/command-menu/use-global-command-source";
import { CommandMenuHost } from "@/components/shell/command-menu-host";

export function AppCommandMenu() {
  useCommandMenuKey();
  useGlobalCommandSource();
  return <CommandMenuHost />;
}
