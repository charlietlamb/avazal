import { Kbd } from "@avazal/ui/components/kbd";
import { Command, CommandInput } from "@avazal/ui/components/ui/dialog/command";
import { CommandDialog } from "@avazal/ui/components/ui/dialog/command-dialog";
import {
  PALETTE_BAND,
  PALETTE_PANEL,
  SCRIM_BACKDROP,
} from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";
import type {
  CommandMenuApp,
  CommandMenuContents,
} from "@/command-menu/command-menu-types";
import { CommandMenuFooter } from "@/components/shell/command-menu/command-menu-footer";
import { MenuSearchGlyph } from "@/components/shell/command-menu/command-menu-glyphs";
import { CommandMenuResults } from "@/components/shell/command-menu/command-menu-results";
import { CommandMenuTabs } from "@/components/shell/command-menu/command-menu-tabs";
import { useCommandMenu } from "@/components/shell/command-menu/use-command-menu";

export const COMMAND_MENU_PLACEHOLDER =
  "Jump to a conversation or run a command";

export function CommandMenu({
  app,
  contents,
  onAppChange,
  onClose,
  onQueryChange,
  open,
  query,
}: {
  readonly app: CommandMenuApp;
  readonly contents: CommandMenuContents;
  readonly onAppChange: (app: CommandMenuApp) => void;
  readonly onClose: () => void;
  readonly onQueryChange: (query: string) => void;
  readonly open: boolean;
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
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      open={open}
      title="Command menu"
    >
      <Command
        className="rounded-none bg-transparent p-0"
        loop
        onKeyDown={menu.onKeyDown}
        onValueChange={menu.setSelected}
        shouldFilter={false}
        value={menu.selected}
      >
        <CommandInput
          aria-label="Search commands"
          className="text-sm placeholder:text-ink-muted"
          icon={<MenuSearchGlyph className="size-4 shrink-0 text-ink-faint" />}
          onValueChange={menu.changeQuery}
          placeholder={COMMAND_MENU_PLACEHOLDER}
          trailing={<Kbd className="text-ink-secondary">esc</Kbd>}
          value={query}
          wrapperClassName={cn("h-11", PALETTE_BAND)}
        />
        <CommandMenuTabs app={app} onAppChange={menu.switchApp} />
        <CommandMenuResults {...menu.results} />
        {query === "" ? <CommandMenuFooter /> : null}
      </Command>
    </CommandDialog>
  );
}
