import { useRef, useState } from "react";
import {
  ChipCloseGlyph,
  ToolSearchGlyph,
} from "@/components/tasks/table/sheet-icons";
import { TOOL } from "@/components/tasks/tool-class";

export function TasksSearch({
  label,
  onSearch,
  search,
}: {
  readonly label: string;
  readonly onSearch: (search: string) => void;
  readonly search: string;
}) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const shown = open || search !== "";
  return (
    <>
      {shown ? (
        <label
          className="inset-ring inset-ring-line-strong mr-1.5 flex h-7 w-47.5 shrink-0 items-center gap-1.5 rounded-control px-2 text-ink-muted"
          data-design="todo-search"
        >
          <ToolSearchGlyph className="size-3.25" />
          <input
            aria-label={`Search ${label}`}
            autoFocus={open}
            className="w-full min-w-0 bg-transparent text-ink text-label leading-4 outline-none placeholder:text-ink-faint"
            onBlur={() => setOpen(false)}
            onChange={(event) => onSearch(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                onSearch("");
                setOpen(false);
              }
            }}
            placeholder="Search"
            ref={input}
            value={search}
          />
          {search === "" ? null : (
            <button
              aria-label="Clear search"
              className="flex shrink-0 rounded-xs outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
              onClick={() => onSearch("")}
              type="button"
            >
              <ChipCloseGlyph className="size-2.75" />
            </button>
          )}
        </label>
      ) : null}
      <button
        aria-label={shown ? "Focus search" : `Search ${label}`}
        className={TOOL}
        data-design="todo-tool"
        onClick={() => {
          setOpen(true);
          input.current?.focus();
        }}
        type="button"
      >
        <ToolSearchGlyph />
      </button>
    </>
  );
}
