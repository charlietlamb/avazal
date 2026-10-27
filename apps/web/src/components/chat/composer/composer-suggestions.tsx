import type { BroadcastRange } from "@avazal/schema/chat-rich-text";
import { FLOATING_PANEL } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Fragment } from "react";
import {
  type Suggestion,
  suggestionKey,
  type Trigger,
} from "@/chat/composer/autocomplete";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import {
  COMPOSER_HEADING,
  COMPOSER_ROW,
  COMPOSER_ROW_NOTE,
  COMPOSER_RULE,
} from "@/components/chat/composer/composer-styles";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";

export const SUGGESTIONS_ID = "composer-suggestions";

const WIDTH: Readonly<Record<Trigger, string>> = {
  "@": "w-75",
  "#": "w-60",
  ":": "w-60",
};

const BROADCAST_NOTE: Readonly<Record<BroadcastRange, string>> = {
  here: "Active members",
  channel: "Everyone in the channel",
  everyone: "Everyone in the workspace",
};

export const optionId = (index: number) => `${SUGGESTIONS_ID}-${index}`;

function SuggestionFace({ suggestion }: { readonly suggestion: Suggestion }) {
  switch (suggestion.kind) {
    case "member":
      return (
        <>
          <ChatAvatar
            size="xs"
            speaker={{
              id: suggestion.member.externalId,
              name: suggestion.member.name,
              imageUrl: suggestion.member.avatarUrl,
              emoji: null,
              isApp: suggestion.member.kind !== "person",
            }}
          />
          <span className="min-w-0 flex-1 truncate">
            {suggestion.member.name}
          </span>
          {suggestion.member.displayName ? (
            <span className={COMPOSER_ROW_NOTE}>
              {suggestion.member.displayName}
            </span>
          ) : null}
        </>
      );
    case "broadcast":
      return (
        <>
          <span className="flex size-4.5 shrink-0 items-center justify-center rounded-sm bg-chip font-normal text-2xs text-ink-secondary">
            @
          </span>
          <span className="flex-1">{suggestion.range}</span>
          <span className={COMPOSER_ROW_NOTE}>
            {BROADCAST_NOTE[suggestion.range]}
          </span>
        </>
      );
    case "channel":
      return (
        <>
          <ConversationIcon
            className="size-3.5"
            conversation={suggestion.conversation}
          />
          <span className="min-w-0 flex-1 truncate">
            {suggestion.conversation.name}
          </span>
        </>
      );
    default:
      return (
        <>
          <span className="flex w-4 shrink-0 justify-center text-sm leading-4.5">
            <EmojiGlyph name={suggestion.name} />
          </span>
          <span className="min-w-0 flex-1 truncate">:{suggestion.name}:</span>
          {suggestion.custom ? (
            <span className={COMPOSER_ROW_NOTE}>Custom</span>
          ) : null}
        </>
      );
  }
}

function Rule() {
  return (
    <div className={COMPOSER_RULE}>
      <span />
    </div>
  );
}

export function ComposerSuggestions({
  highlighted,
  onChoose,
  onHighlight,
  suggestions,
  trigger,
}: {
  readonly highlighted: number;
  readonly onChoose: (suggestion: Suggestion) => void;
  readonly onHighlight: (index: number) => void;
  readonly suggestions: readonly Suggestion[];
  readonly trigger: Trigger;
}) {
  if (suggestions.length === 0) {
    return null;
  }
  const firstBroadcast = suggestions.findIndex(
    (suggestion) => suggestion.kind === "broadcast"
  );
  return (
    <div
      className={cn(
        "absolute bottom-full left-0 z-20 mb-1.5 flex max-h-80 flex-col overflow-y-auto",
        WIDTH[trigger],
        FLOATING_PANEL
      )}
      id={SUGGESTIONS_ID}
      role="listbox"
    >
      {trigger === "@" && firstBroadcast !== 0 ? (
        <p className={COMPOSER_HEADING}>People</p>
      ) : null}
      {suggestions.map((suggestion, index) => (
        <Fragment key={suggestionKey(suggestion)}>
          {index === firstBroadcast && index > 0 ? <Rule /> : null}
          <div
            aria-selected={index === highlighted}
            className={cn(
              COMPOSER_ROW,
              suggestion.kind === "member" && "h-7.5"
            )}
            data-highlighted={index === highlighted ? "" : undefined}
            id={optionId(index)}
            onMouseDown={(event) => {
              event.preventDefault();
              onChoose(suggestion);
            }}
            onMouseMove={() => onHighlight(index)}
            role="option"
            tabIndex={-1}
          >
            <SuggestionFace suggestion={suggestion} />
          </div>
        </Fragment>
      ))}
    </div>
  );
}
