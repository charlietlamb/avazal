import {
  closeCommandMenu,
  setCommandMenuQuery,
  useCommandMenuOpen,
} from "@/command-menu/command-menu-state";
import { useCommandMenuContents } from "@/command-menu/command-sources";
import { CommandMenu } from "@/components/shell/command-menu";

export function CommandMenuHost() {
  const open = useCommandMenuOpen();
  const { groups, placeholder } = useCommandMenuContents();
  return (
    <CommandMenu
      groups={groups}
      onClose={closeCommandMenu}
      onQueryChange={setCommandMenuQuery}
      open={open}
      placeholder={placeholder}
    />
  );
}
