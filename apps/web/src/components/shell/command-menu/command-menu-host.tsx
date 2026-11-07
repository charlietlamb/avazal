import {
  closeCommandMenu,
  setCommandMenuApp,
  setCommandMenuQuery,
  useCommandMenuApp,
  useCommandMenuOpen,
  useCommandMenuQuery,
} from "@/command-menu/command-menu-state";
import { useCommandMenuContents } from "@/command-menu/sources/command-sources";
import { CommandMenu } from "@/components/shell/command-menu/command-menu";

export function CommandMenuHost() {
  const open = useCommandMenuOpen();
  const query = useCommandMenuQuery();
  const app = useCommandMenuApp();
  const contents = useCommandMenuContents();
  return (
    <CommandMenu
      app={app}
      contents={contents}
      onAppChange={setCommandMenuApp}
      onClose={closeCommandMenu}
      onQueryChange={setCommandMenuQuery}
      open={open}
      query={query}
    />
  );
}
