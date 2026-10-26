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
import type { KeyboardEvent } from "react";
import type {
  CommandMenuContents,
  CommandMenuItem,
} from "@/command-menu/command-menu-types";
import { commandMenuView } from "@/command-menu/command-menu-view";
import { CommandMenuFooter } from "@/components/shell/command-menu-footer";
import { MenuSearchGlyph } from "@/components/shell/command-menu-glyphs";
import { CommandMenuRow } from "@/components/shell/command-menu-row";
import { CommandMenuSearchRow } from "@/components/shell/command-menu-search-row";
import { SCRIM_BACKDROP } from "@/components/shell/scrim-backdrop";

const COMMAND_MENU_PLACEHOLDER = "Jump to a conversation or run a command";

const GROUP =
  "p-0 **:[[cmdk-group-heading]]:pb-1.5 first:**:[[cmdk-group-heading]]:pt-2 **:[[cmdk-group-heading]]:pt-3";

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
  const run = (item: CommandMenuItem) => {
    onClose();
    item.onSelect();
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
    }
  };
  const nothing = query.trim() !== "" && sections.length === 0;
  return (
    <CommandDialog
      className={cn(
        "top-35 w-150 animate-none! gap-0 overflow-clip rounded-palette border-0 bg-menu shadow-palette sm:max-w-150 [[data-slot=dialog-overlay]:has(~&)]:animate-none!",
        SCRIM_BACKDROP
      )}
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
        shouldFilter={false}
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
              className={GROUP}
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
