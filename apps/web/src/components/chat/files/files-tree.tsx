import type { ExternalId } from "@avazal/schema/chat-ids";
import type { FileEntry, FileKind } from "@avazal/schema/chat-surfaces";
import { Kbd } from "@avazal/ui/components/kbd";
import { SearchField } from "@avazal/ui/components/search-field";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon, FolderIcon } from "@phosphor-icons/react";
import { type KeyboardEvent, useRef, useState } from "react";
import { type FileGroup, fileTitle } from "@/chat/file-kinds";
import { SearchIcon } from "@/components/chat/chat-icons";
import { FileKindIcon } from "@/components/chat/files/file-kind-icon";
import { useSlashFocus } from "@/components/chat/files/use-slash-focus";

const ROW = cn(
  "flex h-7 w-full items-center gap-1.5 rounded-sm pr-2 text-left text-ink-secondary text-label outline-none hover:bg-alpha-4",
  FOCUS_RING
);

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

function FolderRow({
  group,
  onMove,
  onSelect,
  onToggle,
  open,
  selected,
}: {
  readonly group: FileGroup;
  readonly onMove: (event: KeyboardEvent) => void;
  readonly onSelect: (fileId: ExternalId) => void;
  readonly onToggle: () => void;
  readonly open: boolean;
  readonly selected: ExternalId | null;
}) {
  return (
    <li className="flex flex-col gap-px">
      <button
        aria-expanded={open}
        className={cn(ROW, "pl-2")}
        onClick={onToggle}
        type="button"
      >
        <span className="flex w-3.5 shrink-0 justify-center">
          <CaretRightIcon
            className={cn("size-2.5 text-ink-subtle", open && "rotate-90")}
            weight="bold"
          />
        </span>
        <FolderIcon className="size-3.75 shrink-0 text-icon" />
        <span className="min-w-0 flex-1 truncate">{group.label}</span>
        <span className="text-ink-subtle text-xs tabular-nums">
          {group.entries.length}
        </span>
      </button>
      {open ? (
        <ul className="flex flex-col gap-px">
          {group.entries.map((entry) => (
            <FileRow
              active={entry.file.id === selected}
              entry={entry}
              key={entry.file.id}
              onMove={onMove}
              onSelect={onSelect}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function FileRow({
  active,
  entry,
  onMove,
  onSelect,
}: {
  readonly active: boolean;
  readonly entry: FileEntry;
  readonly onMove: (event: KeyboardEvent) => void;
  readonly onSelect: (fileId: ExternalId) => void;
}) {
  return (
    <li>
      <button
        aria-current={active ? "true" : undefined}
        className={cn(
          ROW,
          "pl-7",
          active && "bg-selected text-ink hover:bg-selected"
        )}
        data-file-row={entry.file.id}
        onClick={() => onSelect(entry.file.id)}
        onKeyDown={onMove}
        type="button"
      >
        <FileKindIcon className="size-3.75" file={entry.file} />
        <span className="min-w-0 truncate">{fileTitle(entry.file)}</span>
      </button>
    </li>
  );
}
