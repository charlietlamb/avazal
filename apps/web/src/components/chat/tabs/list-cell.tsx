import type {
  ListCell as Cell,
  ListColumn,
  ListOption,
} from "@avazal/schema/chat-lists";
import type { ProviderLink } from "@avazal/schema/chat-surfaces";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { memberName, memberSpeaker } from "@/chat/chat-directory";
import {
  type CellEditor,
  cellInput,
  editorFor,
  formatListDate,
  parseCellInput,
  sameCell,
  selectedOptions,
  yearOf,
} from "@/chat/list-cells";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { TickIcon } from "@/components/chat/surfaces/surface-icons";
import { FLOATING_MENU, MENU_ITEM } from "@/components/mail/floating-menu";

const VALUE = "truncate text-ink-body text-label leading-4.5";
const EMPTY = "text-ink-subtle text-xs";

function OptionPill({ option }: { readonly option: ListOption }) {
  return (
    <span className="flex h-5 min-w-0 items-center gap-1.25 rounded-item bg-chip px-1.75">
      <span
        className={cn(
          "size-1.5 shrink-0 rounded-xs",
          option.color === null
            ? "inset-ring inset-ring-ink-faint"
            : "bg-ink-muted"
        )}
      />
      <span className="truncate font-medium text-ink-body text-xs">
        {option.label}
      </span>
    </span>
  );
}

function CellView({
  cell,
  column,
  link,
  primary,
}: {
  readonly cell: Cell | undefined;
  readonly column: ListColumn;
  readonly link: ProviderLink | null;
  readonly primary: boolean;
}) {
  const { members } = useChatDirectory();
  switch (cell?._tag) {
    case "Text":
      return (
        <span className={cn(VALUE, primary && "text-ink")}>{cell.text}</span>
      );
    case "Number":
      return <span className={cn(VALUE, "tabular-nums")}>{cell.value}</span>;
    case "Date":
      return <span className={VALUE}>{formatListDate(cell.date)}</span>;
    case "Select":
      return (
        <span className="flex min-w-0 gap-1">
          {selectedOptions(column, cell).map((option) => (
            <OptionPill key={option.id} option={option} />
          ))}
        </span>
      );
    case "Person": {
      const [first, ...rest] = cell.memberIds;
      return first === undefined ? null : (
        <span className="flex min-w-0 items-center gap-1.5">
          <ChatAvatar size="xs" speaker={memberSpeaker(members, first)} />
          <span className={VALUE}>{memberName(members, first)}</span>
          {rest.length === 0 ? null : (
            <span className={EMPTY}>+{rest.length}</span>
          )}
        </span>
      );
    }
    case "Checkbox":
      return (
        <span
          className={cn(
            "flex size-3.5 items-center justify-center rounded-sm",
            cell.checked
              ? "bg-ink text-panel"
              : "inset-ring inset-ring-ink-ghost"
          )}
        >
          {cell.checked ? <TickIcon /> : null}
        </span>
      );
    case "Comments":
      return cell.count === 0 || link === null ? (
        <span className={cn(EMPTY, "text-ink-muted")}>
          {cell.count === 0 ? "—" : cell.count}
        </span>
      ) : (
        <a
          className="text-ink-muted text-xs hover:text-ink-secondary"
          href={link.webUrl}
          rel="noreferrer"
          target="_blank"
        >
          {cell.count} ↗
        </a>
      );
    default:
      return column.kind === "comments" ? (
        <span className={EMPTY}>—</span>
      ) : null;
  }
}

function TextEditor({
  cell,
  editor,
  onCancel,
  onSave,
}: {
  readonly cell: Cell | undefined;
  readonly editor: "text" | "date" | "number";
  readonly onCancel: () => void;
  readonly onSave: (cell: Cell) => void;
}) {
  const { now } = useChatDirectory();
  const [invalid, setInvalid] = useState(false);
  const commit = (raw: string) => {
    const next = parseCellInput(editor, raw, yearOf(cell, now.getFullYear()));
    if (next === null) {
      setInvalid(true);
      return;
    }
    if (sameCell(cell, next)) {
      onCancel();
      return;
    }
    onSave(next);
  };
  return (
    <span className="flex h-full w-full p-1">
      <input
        aria-invalid={invalid}
        autoFocus
        className={cn(
          "inset-ring inset-ring-ink-faint w-full min-w-0 rounded-item bg-raised px-2 text-ink text-label leading-4.5 shadow-popup outline-none",
          invalid && "inset-ring-destructive/60"
        )}
        defaultValue={cellInput(cell)}
        inputMode={editor === "number" ? "decimal" : undefined}
        onBlur={onCancel}
        onChange={() => setInvalid(false)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit(event.currentTarget.value);
          }
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onCancel();
          }
        }}
      />
    </span>
  );
}

function SelectEditor({
  cell,
  column,
  link,
  onSave,
}: {
  readonly cell: Cell | undefined;
  readonly column: ListColumn;
  readonly link: ProviderLink | null;
  readonly onSave: (cell: Cell) => void;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className="flex h-full w-full items-center px-3 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4">
        <CellView cell={cell} column={column} link={link} primary={false} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className={cn(FLOATING_MENU, "w-48")}>
        {column.options.map((option) => (
          <DropdownMenuItem
            className={MENU_ITEM}
            key={option.id}
            onClick={() => {
              const next: Cell = { _tag: "Select", optionIds: [option.id] };
              if (!sameCell(cell, next)) {
                onSave(next);
              }
            }}
          >
            <OptionPill option={option} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const CELL_BUTTON =
  "flex h-full w-full items-center px-3 text-left outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4";

export function ListCell({
  cell,
  column,
  editing,
  link,
  onEdit,
  onEditEnd,
  onSave,
}: {
  readonly cell: Cell | undefined;
  readonly column: ListColumn;
  readonly editing: boolean;
  readonly link: ProviderLink | null;
  readonly onEdit: () => void;
  readonly onEditEnd: () => void;
  readonly onSave: (cell: Cell) => void;
}) {
  const editor: CellEditor | null = editorFor(column);
  const view = (
    <CellView
      cell={cell}
      column={column}
      link={link}
      primary={column.primary}
    />
  );
  switch (editor) {
    case null:
      return <span className="flex h-full items-center px-3">{view}</span>;
    case "select":
      return (
        <SelectEditor cell={cell} column={column} link={link} onSave={onSave} />
      );
    case "checkbox":
      return (
        <button
          aria-label={`${column.name}: ${cell?._tag === "Checkbox" && cell.checked ? "done" : "not done"}`}
          className={CELL_BUTTON}
          onClick={() =>
            onSave({
              _tag: "Checkbox",
              checked: !(cell?._tag === "Checkbox" && cell.checked),
            })
          }
          type="button"
        >
          {cell?._tag === "Checkbox" ? (
            view
          ) : (
            <CellView
              cell={{ _tag: "Checkbox", checked: false }}
              column={column}
              link={link}
              primary={false}
            />
          )}
        </button>
      );
    default:
      return editing ? (
        <TextEditor
          cell={cell}
          editor={editor}
          onCancel={onEditEnd}
          onSave={(next) => {
            onSave(next);
            onEditEnd();
          }}
        />
      ) : (
        <button className={CELL_BUTTON} onClick={onEdit} type="button">
          {view}
        </button>
      );
  }
}
