import {
  closeCommandMenu,
  closeCommandMenuPage,
  setCommandMenuApp,
  setCommandMenuPageQuery,
  setCommandMenuQuery,
  useCommandMenuApp,
  useCommandMenuOpen,
  useCommandMenuPage,
  useCommandMenuPageQuery,
  useCommandMenuQuery,
} from "@/command-menu/command-menu-state";
import { useCommandMenuContents } from "@/command-menu/sources/command-sources";
import { CommandMenu } from "@/components/shell/command-menu/command-menu";

export function CommandMenuHost() {
  const open = useCommandMenuOpen();
  const query = useCommandMenuQuery();
  const app = useCommandMenuApp();
  const page = useCommandMenuPage();
  const pageQuery = useCommandMenuPageQuery();
  const contents = useCommandMenuContents();
  return (
    <CommandMenu
      app={app}
      contents={contents}
      onAppChange={setCommandMenuApp}
      onBack={closeCommandMenuPage}
      onClose={closeCommandMenu}
      onPageQueryChange={setCommandMenuPageQuery}
      onQueryChange={setCommandMenuQuery}
      open={open}
      page={page}
      pageQuery={pageQuery}
      query={query}
    />
  );
}
