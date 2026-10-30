import { HeaderBar } from "@avazal/ui/components/header-bar";
import { useKeymap } from "@avazal/ui/hooks/use-keymap";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

const COMMIT_DELAY_MS = 200;

const OWNS_ESCAPE = '[role="menu"], [role="dialog"], [role="listbox"]';

const ownsEscape = (event: KeyboardEvent) =>
  event.defaultPrevented ||
  (event.target instanceof Element &&
    event.target.closest(OWNS_ESCAPE) !== null);

export function SearchHeader({
  onClose,
  onQuery,
  query,
}: {
  readonly onClose: () => void;
  readonly onQuery: (query: string) => void;
  readonly query: string;
}) {
  const [draft, setDraft] = useState(query);
  const [seen, setSeen] = useState(query);
  const committed = useRef(query);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (seen !== query) {
    setSeen(query);
    if (query !== committed.current) {
      committed.current = query;
      setDraft(query);
    }
  }

  const commit = (next: string) => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    committed.current = next;
    onQuery(next);
  };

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

  useEffect(
    () => () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    },
    []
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
          const next = event.target.value;
          setDraft(next);
          if (timer.current !== null) {
            clearTimeout(timer.current);
          }
          timer.current = setTimeout(() => commit(next), COMMIT_DELAY_MS);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            commit(draft);
          }
        }}
        placeholder="Search messages, files, people and channels"
        type="text"
        value={draft}
      />
      <span className="shrink-0 text-ink-subtle text-xs">Esc to close</span>
    </HeaderBar>
  );
}
