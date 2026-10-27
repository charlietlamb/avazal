import type { ExternalId } from "@avazal/schema/chat-ids";
import type { FileFilter } from "@avazal/schema/chat-surfaces";
import {
  Toolbar,
  ToolbarCount,
  ToolbarSpacer,
} from "@avazal/ui/components/toolbar";
import { Kbd } from "@avazal/ui/components/ui/kbd";
import { useRef } from "react";
import { FILE_TYPE_OPTIONS, type FileFilters } from "@/chat/file-kinds";
import type { FilterOption } from "@/chat/filter-option";
import { useSlashFocus } from "@/components/chat/files/use-slash-focus";
import { FilterPill } from "@/components/chat/home/filter-pill";
import { SearchField } from "@/components/chat/home/search-field";

export function FilesToolbar({
  count,
  filters,
  onChange,
  sharers,
}: {
  readonly count: string | null;
  readonly filters: FileFilters;
  readonly onChange: (patch: Partial<FileFilters>) => void;
  readonly sharers: readonly FilterOption<ExternalId | null>[];
}) {
  const search = useRef<HTMLInputElement>(null);
  useSlashFocus(search);
  return (
    <Toolbar className="gap-2 pt-3 pb-2">
      <SearchField
        className="h-7 [&_input]:text-xs"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.currentTarget.blur();
          }
        }}
        onValue={(query) => onChange({ query })}
        placeholder="Search files"
        ref={search}
        trailing={<Kbd>/</Kbd>}
        value={filters.query}
      />
      <FilterPill<FileFilter>
        label="Type"
        on={filters.kind !== "all"}
        onChange={(kind) => onChange({ kind })}
        options={FILE_TYPE_OPTIONS}
        value={filters.kind}
      >
        {filters.kind === "all" ? "Type" : undefined}
      </FilterPill>
      <FilterPill<ExternalId | null>
        label="Shared by"
        on={filters.sharer !== null}
        onChange={(sharer) => onChange({ sharer })}
        options={sharers}
        value={filters.sharer}
      >
        {filters.sharer === null ? "Shared by" : undefined}
      </FilterPill>
      <ToolbarSpacer />
      <ToolbarCount>{count}</ToolbarCount>
    </Toolbar>
  );
}
