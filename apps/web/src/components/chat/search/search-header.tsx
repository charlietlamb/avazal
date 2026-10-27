import { SearchField } from "@avazal/ui/components/search-field";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { SearchIcon } from "@/components/chat/chat-icons";

const COMMIT_DELAY_MS = 200;

const OWNS_ESCAPE = '[role="menu"], [role="dialog"], [role="listbox"]';

const ownsEscape = (target: EventTarget | null) =>
  target instanceof Element && target.closest(OWNS_ESCAPE) !== null;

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

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.key === "Escape" &&
      !event.defaultPrevented &&
      !ownsEscape(event.target)
    ) {
      event.preventDefault();
      onClose();
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    };
  }, []);

  return (
    <SearchField variant="header">
      <SearchField.Icon render={<SearchIcon />} />
      <SearchField.Input
        aria-label="Search"
        autoFocus
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            commit(draft);
          }
        }}
        onValue={(next) => {
          setDraft(next);
          if (timer.current !== null) {
            clearTimeout(timer.current);
          }
          timer.current = setTimeout(() => commit(next), COMMIT_DELAY_MS);
        }}
        placeholder="Search messages, files, people and channels"
        type="text"
        value={draft}
      />
      <span className="shrink-0 text-ink-subtle text-xs">Esc to close</span>
    </SearchField>
  );
}
