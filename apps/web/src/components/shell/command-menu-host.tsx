import {
  closeCommandMenu,
  setCommandMenuQuery,
  useCommandMenuOpen,
  useCommandMenuQuery,
} from "@/command-menu/command-menu-state";
import { useCommandMenuContents } from "@/command-menu/command-sources";
import { CommandMenu } from "@/components/shell/command-menu";

export function CommandMenuHost() {
  const open = useCommandMenuOpen();
  const query = useCommandMenuQuery();
  const contents = useCommandMenuContents();
  return (
    <CommandMenu
      contents={contents}
      onClose={closeCommandMenu}
      onQueryChange={setCommandMenuQuery}
      open={open}
      query={query}
    />
  );
}
