import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { Button } from "@avazal/ui/components/buttons/button";
import { MENU_NOTE, MENU_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Combobox } from "@base-ui/react/combobox";
import { useState } from "react";
import { MessageSearchResult } from "@/components/tasks/messages/message-search-result";
import { useMessageSearch } from "@/components/tasks/messages/message-search-state";

const LABEL = "Search messages or paste a Slack link";

export function MessageSearchPicker({
  autoFocus,
  disabled = false,
  onBlur,
  onCancel,
  onSelect,
}: {
  readonly autoFocus?: boolean;
  readonly disabled?: boolean;
  readonly onBlur?: () => void;
  readonly onCancel?: () => void;
  readonly onSelect: (ref: TaskRef) => void;
}) {
  const { state, actions } = useMessageSearch(onSelect, disabled);
  const [open, setOpen] = useState(false);
  const { search, select, pasted } = state;
  const locked = disabled || select.isPending;
  const paste = () => {
    if (pasted !== null && !locked) {
      onSelect(pasted);
    }
  };
  return (
    <Combobox.Root<ChatMessage>
      autoHighlight
      disabled={locked}
      filter={null}
      inputValue={state.input}
      items={state.messages}
      onInputValueChange={(value, details) => {
        if (
          details.reason === "input-change" ||
          details.reason === "input-clear"
        ) {
          actions.setInput(value);
        }
      }}
      onOpenChange={(next, details) => {
        setOpen(next);
        if (!next && details.reason === "escape-key") {
          onCancel?.();
        }
        if (!next && details.reason === "focus-out") {
          onBlur?.();
        }
      }}
      onValueChange={(message) => {
        if (message !== null) {
          actions.pick(message);
          setOpen(true);
        }
      }}
      open={open}
      value={null}
    >
      <Combobox.Input
        aria-label={LABEL}
        autoFocus={autoFocus}
        className="h-8 w-full min-w-0 rounded-control bg-transparent px-2 text-ink text-label outline-none ring-1 ring-border ring-inset placeholder:text-ink-subtle focus:ring-ring disabled:opacity-50"
        onKeyDown={(event) => {
          if (event.key === "Enter" && pasted !== null) {
            event.preventDefault();
            event.stopPropagation();
            paste();
          }
          if (event.key === "Escape") {
            event.stopPropagation();
            if (!open) {
              onCancel?.();
            }
          }
        }}
        onPaste={(event) => {
          const ref = event.clipboardData.getData("text/plain");
          actions.setInput(ref);
        }}
        placeholder={LABEL}
      />
      <Combobox.Portal>
        <Combobox.Positioner className="z-50" sideOffset={4}>
          <Combobox.Popup
            className={cn(MENU_SURFACE, "w-96 max-w-[calc(100vw-2rem)]")}
            data-design="todo-message-search"
          >
            <div className="h-64 overflow-y-auto overscroll-contain">
              {pasted === null ? null : (
                <Button
                  className="w-full justify-start"
                  onClick={paste}
                  size="mail"
                  variant="quiet"
                >
                  Attach Slack message
                </Button>
              )}
              <Combobox.List>
                {state.messages.map((message) => (
                  <MessageSearchResult
                    disabled={locked}
                    key={`${message.conversationId}:${message.id}`}
                    lookups={state.lookups}
                    message={message}
                  />
                ))}
              </Combobox.List>
              {state.searching ? (
                <p className={MENU_NOTE} role="status">
                  Searching messages…
                </p>
              ) : null}
              {!state.searchable && pasted === null ? (
                <p className={MENU_NOTE}>
                  Type at least two characters or paste a Slack message link.
                </p>
              ) : null}
              {state.searchable &&
              !state.searching &&
              !search.isError &&
              state.messages.length === 0 ? (
                <p className={MENU_NOTE}>
                  No matching messages. Try different words or paste a Slack
                  link.
                </p>
              ) : null}
              {state.warning ? (
                <p className={MENU_NOTE} role="status">
                  Slack search is busy or unavailable. These results may be
                  incomplete; retry or paste a link.
                </p>
              ) : null}
              {search.isError || state.warning ? (
                <Button
                  disabled={search.isFetching}
                  onClick={() => search.refetch()}
                  size="mail"
                  variant="quiet"
                >
                  Retry search
                </Button>
              ) : null}
              {search.isError ? (
                <p className={MENU_NOTE} role="alert">
                  Couldn’t search messages. Retry or paste a Slack link.
                </p>
              ) : null}
              {search.hasNextPage ? (
                <Button
                  disabled={search.isFetchingNextPage}
                  onClick={() => search.fetchNextPage()}
                  size="mail"
                  variant="quiet"
                >
                  {search.isFetchingNextPage ? "Loading more…" : "Show more"}
                </Button>
              ) : null}
              {!search.hasNextPage && search.data?.pages.at(-1)?.more ? (
                <p className={MENU_NOTE}>
                  Refine your search to find more messages.
                </p>
              ) : null}
            </div>
            <div
              className="flex h-9 items-center gap-2 border-border-subtle border-t px-2 text-ink-faint text-xs"
              role="status"
            >
              {select.isPending
                ? "Getting message link…"
                : "↑ ↓ to choose · Enter to attach · Esc to close"}
              {select.isError ? (
                <Button
                  onClick={() =>
                    select.variables !== undefined &&
                    actions.pick(select.variables)
                  }
                  size="mail"
                  variant="quiet"
                >
                  Retry link
                </Button>
              ) : null}
              {select.isError ? (
                <span role="alert">Couldn’t get link</span>
              ) : null}
            </div>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
