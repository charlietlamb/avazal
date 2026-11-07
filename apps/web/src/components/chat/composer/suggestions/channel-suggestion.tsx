import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import type { SuggestionProps } from "@/components/chat/composer/suggestions/suggestion-row";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";

export function ChannelSuggestion({
  query,
  suggestion: { conversation },
}: SuggestionProps<"channel">) {
  const detail =
    conversation.kind === "private" ? "Private" : conversation.purpose;
  return (
    <>
      <SuggestionMenu.Lead>
        <ConversationIcon conversation={conversation} />
      </SuggestionMenu.Lead>
      <SuggestionMenu.Name match={query}>
        {conversation.name ?? "channel"}
      </SuggestionMenu.Name>
      {detail ? <SuggestionMenu.Detail>{detail}</SuggestionMenu.Detail> : null}
    </>
  );
}
