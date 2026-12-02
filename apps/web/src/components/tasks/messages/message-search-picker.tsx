import type { RemoteMessageHit } from "@avazal/schema/chat/api/search";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { Button } from "@avazal/ui/components/buttons/button";
import { MENU_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Combobox } from "@base-ui/react/combobox";
import { type FocusEvent, useRef, useState } from "react";
import { MessageSearchResult } from "@/components/tasks/messages/message-search-result";
import { useMessageSearch } from "@/components/tasks/messages/message-search-state";
import { MessageSearchStatus } from "@/components/tasks/messages/message-search-status";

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
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const leave = (event: FocusEvent<HTMLElement>) => {
    const target = event.relatedTarget;
    if (
      target instanceof Node &&
      (input.current?.contains(target) || popup.current?.contains(target))
    ) {
      return;
    }
    onBlur?.();
  };
  const { select, pasted } = state;
  const locked = disabled || select.isPending;
  const paste = () => {
    if (pasted !== null && !locked) {
      onSelect(pasted);
    }
  };
  return (
    <Combobox.Root<RemoteMessageHit>
      autoHighlight
      disabled={disabled}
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
        if (!next && details.reason === "item-press") {
          details.cancel();
          return;
        }
        setOpen(next);
        if (!next && details.reason === "escape-key") {
          onCancel?.();
        }
        if (!next && details.reason === "outside-press") {
          onBlur?.();
        }
      }}
      onValueChange={(message) => {
        if (message !== null && !locked) {
          actions.pick(message);
          setOpen(true);
        }
      }}
      open={open}
      readOnly={select.isPending}
      value={null}
    >
      <Combobox.Input
        aria-label={LABEL}
        autoFocus={autoFocus}
        className="h-8 w-full min-w-0 rounded-control bg-transparent px-2 text-ink text-label outline-none ring-1 ring-border ring-inset placeholder:text-ink-subtle focus:ring-ring disabled:opacity-50"
        onBlur={leave}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            (pasted !== null || state.messages.length === 0)
          ) {
            event.preventBaseUIHandler();
            event.preventDefault();
            event.stopPropagation();
            paste();
          }
          if (event.key === "Escape") {
            event.stopPropagation();
            if (!open || select.isPending) {
              onCancel?.();
            }
          }
        }}
        placeholder={LABEL}
        ref={input}
      />
      <Combobox.Portal>
        <Combobox.Positioner className="z-50" sideOffset={4}>
          <Combobox.Popup
            className={cn(MENU_SURFACE, "w-96 max-w-[calc(100vw-2rem)]")}
            data-design="todo-message-search"
            onBlur={leave}
            ref={popup}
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
                    key={`${message.conversationId}:${message.messageId}`}
                    lookups={state.lookups}
                    message={message}
                  />
                ))}
              </Combobox.List>
              <MessageSearchStatus state={state} />
            </div>
            <div
              className="flex h-9 items-center gap-2 border-border-subtle border-t px-2 text-ink-faint text-xs"
              role="status"
            >
              {select.isError ? (
                <span role="alert">Couldn’t attach this message.</span>
              ) : (
                <span>
                  {select.isPending
                    ? "Attaching message…"
                    : "↑ ↓ to choose · Enter to attach · Esc to close"}
                </span>
              )}
              {select.isError ? (
                <Button
                  onClick={() =>
                    select.variables !== undefined &&
                    actions.pick(select.variables)
                  }
                  size="mail"
                  variant="quiet"
                >
                  Retry attachment
                </Button>
              ) : null}
            </div>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
