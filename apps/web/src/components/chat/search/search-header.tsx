import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import type { ResultCursor } from "@/components/chat/search/use-result-cursor";
import { useSearchDraft } from "@/components/chat/search/use-search-draft";

const OWNS_ESCAPE = '[role="menu"], [role="dialog"], [role="listbox"]';

const ownsEscape = (event: KeyboardEvent) =>
  event.defaultPrevented ||
  (event.target instanceof Element &&
    event.target.closest(OWNS_ESCAPE) !== null);

export function SearchHeader({
  aside,
  cursor,
  note,
  onClose,
  onQuery,
  onSubmit,
  query,
}: {
  readonly aside: ReactNode;
  readonly cursor: ResultCursor;
  readonly note: string;
  readonly onClose: () => void;
  readonly onQuery: (query: string) => void;
  readonly onSubmit: (query: string) => string;
  readonly query: string;
}) {
  const search = useSearchDraft({ onQuery, onSubmit, query });

  useKeymap(
    (event) => {
      if (event.key !== "Escape") {
        return false;
      }
      onClose();
      return true;
    },
    { ignore: ownsEscape }
  );

  return (
    <HeaderBar className="gap-2 border-b-0" size="pane">
      <MagnifyingGlassIcon
        aria-hidden="true"
        className="size-4.5 shrink-0 text-icon"
        weight="bold"
      />
      <input
        aria-label="Search"
        autoFocus
        className="min-w-0 flex-1 bg-transparent font-medium text-ink text-title caret-ink outline-none placeholder:font-normal placeholder:text-ink-subtle"
        onChange={(event) => {
          cursor.reset();
          search.type(event.target.value);
        }}
        onKeyDown={(event) => {
          if (!cursor.onKeyDown(event) && event.key === "Enter") {
            search.submit();
          }
        }}
        placeholder="Search messages, files, people and channels"
        type="text"
        value={search.draft}
      />
      <span
        className="min-w-20 shrink-0 text-right text-ink-subtle text-xs tabular-nums"
        key={note}
      >
        {note}
      </span>
      <span aria-hidden="true" className="h-3 w-px shrink-0 bg-hairline" />
      {aside}
    </HeaderBar>
  );
}
