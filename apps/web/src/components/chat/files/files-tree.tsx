import type { ExternalId } from "@avazal/schema/chat/ids";
import type { FileKind } from "@avazal/schema/chat/surfaces";
import { Kbd } from "@avazal/ui/components/kbd";
import { SearchField } from "@avazal/ui/components/search-field/search-field";
import { type KeyboardEvent, useRef, useState } from "react";
import type { FileGroup } from "@/chat/media/file-kinds";
import { SearchIcon } from "@/components/chat/chat-icons";
import { FolderRow } from "@/components/chat/files/folder-row";
import { useSlashFocus } from "@/components/chat/files/use-slash-focus";

const STEP: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

export function FilesTree({
  count,
  groups,
  onQuery,
  onSelect,
  query,
  selected,
}: {
  readonly count: number | null;
  readonly groups: readonly FileGroup[];
  readonly onQuery: (query: string) => void;
  readonly onSelect: (fileId: ExternalId) => void;
  readonly query: string;
  readonly selected: ExternalId | null;
}) {
  const search = useRef<HTMLInputElement>(null);
  useSlashFocus(search);
  const [closed, setClosed] = useState<ReadonlySet<FileKind>>(new Set());
  const toggle = (kind: FileKind) => {
    const next = new Set(closed);
    if (!next.delete(kind)) {
      next.add(kind);
    }
    setClosed(next);
  };
  const visible = groups.flatMap((group) =>
    closed.has(group.kind) ? [] : group.entries
  );
  const move = (event: KeyboardEvent) => {
    const step = STEP[event.key];
    if (step === undefined || visible.length === 0) {
      return;
    }
    event.preventDefault();
    const at = visible.findIndex((entry) => entry.file.id === selected);
    const next = visible.at(
      Math.min(visible.length - 1, Math.max(0, at + step))
    );
    if (next !== undefined) {
      onSelect(next.file.id);
      document
        .querySelector<HTMLElement>(`[data-file-row="${next.file.id}"]`)
        ?.focus();
    }
  };
  return (
    <nav
      aria-label="Files"
      className="flex w-70 shrink-0 flex-col gap-2 px-2 pt-2.5 shadow-[inset_-1px_0_0_var(--color-border)]"
    >
      <div className="flex h-7 shrink-0 items-center justify-between px-2">
        <h2 className="font-medium text-ink-muted text-xs leading-4">
          All files
        </h2>
        <span className="text-ink-subtle text-xs tabular-nums leading-4">
          {count}
        </span>
      </div>
      <SearchField className="h-7.5 w-full shrink-0">
        <SearchField.Icon render={<SearchIcon />} />
        <SearchField.Input
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.currentTarget.blur();
            }
          }}
          onValue={onQuery}
          placeholder="Filter names and people"
          ref={search}
          value={query}
        />
        <Kbd>/</Kbd>
      </SearchField>
      <ul className="no-scrollbar flex min-h-0 flex-1 flex-col gap-px overflow-y-auto pt-1 pb-3">
        {groups.map((group) => (
          <FolderRow
            group={group}
            key={group.kind}
            onMove={move}
            onSelect={onSelect}
            onToggle={() => toggle(group.kind)}
            open={!closed.has(group.kind)}
            selected={selected}
          />
        ))}
      </ul>
    </nav>
  );
}
