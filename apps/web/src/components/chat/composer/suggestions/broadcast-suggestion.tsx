import type { BroadcastRange } from "@avazal/schema/chat/messages/rich-text";
import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import type { SuggestionProps } from "@/components/chat/composer/suggestions/suggestion-row";

const detail = (range: BroadcastRange, channel: string | null) => {
  switch (range) {
    case "here":
      return "Active members";
    case "channel":
      return channel === null
        ? "Everyone in the channel"
        : `Everyone in #${channel}`;
    default:
      return "Everyone in the workspace";
  }
};

export function BroadcastSuggestion({
  query,
  suggestion: { range },
}: SuggestionProps<"broadcast">) {
  const { meta } = useComposer();
  return (
    <>
      <SuggestionMenu.Lead className="rounded-tile bg-attention-surface font-medium text-2xs text-attention leading-3.5">
        @
      </SuggestionMenu.Lead>
      <SuggestionMenu.Name match={query}>{range}</SuggestionMenu.Name>
      <SuggestionMenu.Detail>
        {detail(range, meta.conversation.name)}
      </SuggestionMenu.Detail>
    </>
  );
}
