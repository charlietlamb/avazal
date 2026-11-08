import {
  CommandGroup,
  CommandList,
  CommandSeparator,
} from "@avazal/ui/components/ui/dialog/command";
import { PALETTE_GROUP } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { RefObject } from "react";
import type {
  CommandMenuApp,
  CommandMenuItem,
  CommandMenuSection,
} from "@/command-menu/command-menu-types";
import { CommandMenuRow } from "@/components/shell/command-menu/command-menu-row";
import { CommandMenuSearchRow } from "@/components/shell/command-menu/command-menu-search-row";
import { commandMenuAppLabel } from "@/components/shell/command-menu/command-menu-tabs";

export interface CommandMenuResultsProps {
  readonly app: CommandMenuApp;
  readonly listRef: RefObject<HTMLDivElement | null>;
  readonly query: string;
  readonly run: (item: CommandMenuItem) => void;
  readonly runSearch: () => void;
  readonly searchText: string | null;
  readonly sections: readonly CommandMenuSection[];
}

export function CommandMenuResults({
  app,
  className,
  listRef,
  query,
  run,
  runSearch,
  searchText,
  sections,
}: CommandMenuResultsProps & { readonly className?: string }) {
  return (
    <CommandList
      className={cn("max-h-97 scroll-py-1.5 p-1.5", className)}
      ref={listRef}
    >
      {sections.length === 0 ? (
        <p className="px-2.5 pt-2.5 pb-2 text-ink-muted text-label">
          {query.trim() === ""
            ? `Nothing in ${commandMenuAppLabel(app)} yet.`
            : "No conversation or command called that."}
        </p>
      ) : null}
      {sections.map((section) => (
        <CommandGroup
          className={PALETTE_GROUP}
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
  );
}
