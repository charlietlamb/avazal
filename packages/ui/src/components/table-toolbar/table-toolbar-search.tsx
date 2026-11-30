import { SearchField } from "@avazal/ui/components/search-field/search-field";
import {
  ChipCloseGlyph,
  ToolSearchGlyph,
} from "@avazal/ui/components/table-toolbar/sheet-icons";
import { TOOL_ICON } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import {
  useDesign,
  useTableToolbar,
} from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import { useRef, useState } from "react";

export function TableToolbarSearch({ label }: { readonly label: string }) {
  const { actions, state } = useTableToolbar();
  const design = useDesign("search");
  const tool = useDesign("tool");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const shown = open || state.search !== "";
  return (
    <>
      {shown ? (
        <SearchField data-design={design} variant="tool">
          <SearchField.Icon render={<ToolSearchGlyph />} />
          <SearchField.Input
            aria-label={`Search ${label}`}
            autoFocus={open}
            onBlur={() => setOpen(false)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                actions.setSearch("");
                setOpen(false);
              }
            }}
            onValue={actions.setSearch}
            placeholder="Search"
            ref={input}
            type="text"
            value={state.search}
          />
          {state.search === "" ? null : (
            <button
              aria-label="Clear search"
              className="flex shrink-0 rounded-xs outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
              onClick={() => actions.setSearch("")}
              type="button"
            >
              <ChipCloseGlyph className="size-2.75" />
            </button>
          )}
        </SearchField>
      ) : null}
      <button
        aria-label={shown ? "Focus search" : `Search ${label}`}
        className={TOOL_ICON}
        data-design={tool}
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
