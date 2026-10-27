import type { Conversation } from "@avazal/schema/chat";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import {
  conversationTitle,
  conversationWithId,
  isChannel,
  type Members,
} from "@/chat/chat-directory";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useForward } from "@/components/chat/composer/forward-context";
import { FIELD } from "@/components/chat/forward/forward-styles";
import { TargetRow } from "@/components/chat/forward/target-row";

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
  const [query, setQuery] = useState("");
  const picked =
    state.target === null
      ? undefined
      : conversationWithId(conversations, state.target);
  const options = forwardTargets([...conversations.values()], members, query);
  return (
    <div className="flex flex-col gap-1.5">
      <div
        className={cn(
          FIELD,
          "flex min-h-8 items-center gap-1.5 py-1 pr-1 pl-2.5"
        )}
      >
        <span className="text-ink-subtle text-label leading-4">To</span>
        {picked === undefined ? (
          <input
            aria-label="Forward to"
            autoFocus
            className="min-w-0 flex-1 bg-transparent text-ink text-label leading-4 outline-none placeholder:text-ink-subtle"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search channels and people"
            value={query}
          />
        ) : (
          <span className="flex h-6 items-center gap-1.5 rounded-item bg-alpha-8 px-1.5">
            <span className="font-medium text-ink text-xs">
              {isChannel(picked) ? "# " : ""}
              {conversationTitle(picked, members)}
            </span>
            <button
              aria-label="Remove"
              className="text-ink-subtle text-xs hover:text-ink"
              onClick={() => actions.pick(null)}
              type="button"
            >
              ×
            </button>
          </span>
        )}
      </div>
      {picked === undefined && options.length > 0 ? (
        <div className="flex flex-col rounded-lg border-edge border-thin bg-raised p-1">
          {options.map((conversation) => (
            <TargetRow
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
