import { Command } from "@avazal/ui/components/ui/dialog/command";
import { CommandDialog } from "@avazal/ui/components/ui/dialog/command-dialog";
import { PALETTE_PANEL, SCRIM_BACKDROP } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";
import type {
  CommandMenuApp,
  CommandMenuContents,
  CommandMenuPage,
} from "@/command-menu/command-menu-types";
import { CommandMenuFooter } from "@/components/shell/command-menu/command-menu-footer";
import { CommandMenuInput } from "@/components/shell/command-menu/command-menu-input";
import { CommandMenuResults } from "@/components/shell/command-menu/command-menu-results";
import { CommandMenuTabs } from "@/components/shell/command-menu/command-menu-tabs";
import { ThemeCommandPage } from "@/components/shell/command-menu/theme-command-page";
import { useCommandMenu } from "@/components/shell/command-menu/use-command-menu";

export const COMMAND_MENU_PLACEHOLDER =
  "Jump to a conversation or run a command";

export function CommandMenu({
  app,
  contents,
  onAppChange,
  onBack,
  onClose,
  onPageQueryChange,
  onQueryChange,
  open,
  page,
  pageQuery,
  query,
}: {
  readonly app: CommandMenuApp;
  readonly contents: CommandMenuContents;
  readonly onAppChange: (app: CommandMenuApp) => void;
  readonly onBack: () => void;
  readonly onClose: () => void;
  readonly onPageQueryChange: (query: string) => void;
  readonly onQueryChange: (query: string) => void;
  readonly open: boolean;
  readonly page: CommandMenuPage | null;
  readonly pageQuery: string;
  readonly query: string;
}) {
  const ran = useRef(false);
  const finish = () => {
    ran.current = true;
    onClose();
  };
  const menu = useCommandMenu({
    app,
    contents,
    onAppChange,
    onClose: finish,
    onQueryChange,
    query,
  });
  return (
    <CommandDialog
      className={cn(PALETTE_PANEL, "w-150 sm:max-w-150", SCRIM_BACKDROP)}
      description="Run a command or jump to a place"
      finalFocus={() => {
        const restore = !ran.current;
        ran.current = false;
        return restore;
      }}
      onOpenChange={(next, details) => {
        if (next) {
          return;
        }
        if (page !== null && details.reason === "escape-key") {
          onBack();
          return;
        }
        onClose();
      }}
      open={open}
      title="Command menu"
    >
      {page === "theme" ? (
        <ThemeCommandPage
          onDone={onClose}
          onQueryChange={onPageQueryChange}
          query={pageQuery}
        />
      ) : (
        <Command
          className="rounded-none bg-transparent p-0"
          loop
          onKeyDown={menu.onKeyDown}
          onValueChange={menu.setSelected}
          shouldFilter={false}
          value={menu.selected}
        >
          <CommandMenuInput
            label="Search commands"
            onValueChange={menu.changeQuery}
            placeholder={COMMAND_MENU_PLACEHOLDER}
            value={query}
          />
          <CommandMenuTabs app={app} onAppChange={menu.switchApp} />
          <CommandMenuResults {...menu.results} />
          {query === "" ? <CommandMenuFooter /> : null}
        </Command>
      )}
    </CommandDialog>
  );
}
