import type { Conversation } from "@avazal/schema/chat/chat";
import { RecipientField } from "@avazal/ui/components/inputs/recipient-field";
import { useListCursor } from "@/chat/commands/use-list-cursor";
import {
  conversationTitle,
  conversationWithId,
  isChannel,
  type Members,
} from "@/chat/directory/chat-directory";
import { useForward } from "@/components/chat/composer/forward/forward-context";
import { TargetRow } from "@/components/chat/forward/target-row";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const SUGGESTIONS = 6;

const forwardTargets = (
  conversations: readonly Conversation[],
  members: Members,
  query: string
): readonly Conversation[] => {
  const needle = query.trim().toLowerCase();
  return conversations
    .filter((conversation) => !(conversation.archived || conversation.readOnly))
    .filter((conversation) =>
      conversationTitle(conversation, members).toLowerCase().includes(needle)
    )
    .slice(0, SUGGESTIONS);
};

export function ForwardTarget() {
  const { conversations, members } = useChatDirectory();
  const { actions, state } = useForward();
  const { active, onKey, query, setQuery } = useListCursor();
  const picked =
    state.target === null
      ? undefined
      : conversationWithId(conversations, state.target);
  const options = forwardTargets([...conversations.values()], members, query);
  return (
    <div className="flex flex-col gap-1.5">
      <RecipientField>
        {picked === undefined ? (
          <input
            aria-autocomplete="list"
            aria-controls="forward-results"
            aria-expanded={options.length > 0}
            aria-label="Forward to"
            autoFocus
            className="min-w-0 flex-1 bg-transparent text-ink text-label leading-4 outline-none placeholder:text-ink-subtle"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (onKey(event.key, options.length)) {
                event.preventDefault();
              }
              if (event.key === "Enter" && !(event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                const target = options[active];
                if (target !== undefined) {
                  actions.pick(target.id);
                  setQuery("");
                }
              }
            }}
            placeholder="Search channels and people"
            role="combobox"
            value={query}
          />
        ) : (
          <span className="flex h-6 min-w-0 max-w-full items-center gap-1.5 rounded-item bg-alpha-8 px-1.5">
            <span className="truncate font-medium text-ink text-xs">
              {isChannel(picked) ? "# " : ""}
              {conversationTitle(picked, members)}
            </span>
            <button
              aria-label="Remove"
              className="shrink-0 text-ink-subtle text-xs hover:text-ink"
              onClick={() => actions.pick(null)}
              type="button"
            >
              ×
            </button>
          </span>
        )}
      </RecipientField>
      {picked === undefined && options.length > 0 ? (
        <div
          className="flex max-h-54 flex-col overflow-y-auto"
          id="forward-results"
          role="listbox"
        >
          {options.map((conversation, index) => (
            <TargetRow
              active={index === active}
              conversation={conversation}
              key={conversation.id}
              onPick={(id) => {
                actions.pick(id);
                setQuery("");
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
