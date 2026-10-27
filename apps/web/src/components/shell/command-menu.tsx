import {
  Command,
  CommandGroup,
  CommandInput,
  CommandList,
  CommandSeparator,
} from "@avazal/ui/components/ui/command";
import { CommandDialog } from "@avazal/ui/components/ui/command-dialog";
import { Kbd } from "@avazal/ui/components/ui/kbd";
import { cn } from "@avazal/ui/lib/utils";
import { type KeyboardEvent, useState } from "react";
import type {
  CommandMenuContents,
  CommandMenuItem,
} from "@/command-menu/command-menu-types";
import { commandMenuView } from "@/command-menu/command-menu-view";
import { CommandMenuFooter } from "@/components/shell/command-menu-footer";
import { MenuSearchGlyph } from "@/components/shell/command-menu-glyphs";
import { CommandMenuRow } from "@/components/shell/command-menu-row";
import { CommandMenuSearchRow } from "@/components/shell/command-menu-search-row";
import {
  COMMAND_GROUP,
  PALETTE_PANEL,
} from "@/components/shell/command-menu-styles";
import { SCRIM_BACKDROP } from "@/components/shell/scrim-backdrop";
import { openInNewTab } from "@/tabs/tab-store";

const COMMAND_MENU_PLACEHOLDER = "Jump to a conversation or run a command";

export function CommandMenu({
  contents,
  onClose,
  onQueryChange,
  open,
  query,
}: {
  readonly contents: CommandMenuContents;
  readonly onClose: () => void;
  readonly onQueryChange: (query: string) => void;
  readonly open: boolean;
  readonly query: string;
}) {
  const { sections, searchText } = commandMenuView(contents, query);
  const [selected, setSelected] = useState("");
  const run = (item: CommandMenuItem) => {
    onClose();
    item.onSelect();
  };
  const runInNewTab = () => {
    const item = sections
      .flatMap((section) => section.items)
      .find((candidate) => candidate.key === selected);
    if (item === undefined) {
      return false;
    }
    if (item.tab === undefined) {
      run(item);
      return true;
    }
    onClose();
    openInNewTab(item.tab);
    return true;
  };
  const runSearch = () => {
    if (searchText === null || contents.search === null) {
      return;
    }
    onClose();
    contents.search(searchText);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" && event.shiftKey && searchText !== null) {
      event.preventDefault();
      runSearch();
      return;
    }
    if (
      event.key === "Enter" &&
      (event.metaKey || event.ctrlKey) &&
      runInNewTab()
    ) {
      event.preventDefault();
    }
  };
  const nothing = query.trim() !== "" && sections.length === 0;
  return (
    <CommandDialog
      className={cn(PALETTE_PANEL, "w-150 sm:max-w-150", SCRIM_BACKDROP)}
      description="Run a command or jump to a place"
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
        onKeyDown={onKeyDown}
        onValueChange={setSelected}
        shouldFilter={false}
        value={selected}
      >
        <CommandInput
          aria-label="Search commands"
          icon={<MenuSearchGlyph className="size-4 shrink-0 text-ink-faint" />}
          onValueChange={onQueryChange}
          placeholder={COMMAND_MENU_PLACEHOLDER}
          trailing={<Kbd>esc</Kbd>}
          value={query}
        />
        <CommandList className="max-h-105 scroll-py-1.5 p-1.5">
          {nothing ? (
            <p className="px-2.5 pt-2.5 pb-2 text-ink-faint text-label">
              No conversation or command called that.
            </p>
          ) : null}
          {sections.map((section) => (
            <CommandGroup
              className={COMMAND_GROUP}
              heading={section.heading ?? undefined}
              key={section.heading ?? "matches"}
            >
              {section.items.map((item) => (
                <CommandMenuRow
                  item={item}
                  key={item.key}
                  onSelect={() => run(item)}
                  query={query}
                />
              ))}
            </CommandGroup>
          ))}
          {searchText !== null && sections.length > 0 ? (
            <CommandSeparator alwaysRender />
          ) : null}
          {searchText === null ? null : (
            <CommandMenuSearchRow onSelect={runSearch} text={searchText} />
          )}
        </CommandList>
        {query === "" ? <CommandMenuFooter /> : null}
      </Command>
    </CommandDialog>
  );
}
