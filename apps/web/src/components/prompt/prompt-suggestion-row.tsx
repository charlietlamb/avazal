import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { ListChecksIcon } from "@phosphor-icons/react";
import { ChannelSuggestion } from "@/components/chat/composer/suggestions/channel-suggestion";
import { MemberSuggestion } from "@/components/chat/composer/suggestions/member-suggestion";
import { AgentIcon } from "@/components/triggers/pills/agent-icon";
import type { PromptSuggestion } from "@/prompt/prompt-suggestions";
import { PLACES } from "@/triggers/places";
import { listTitle } from "@/triggers/trigger-routes";

export function PromptSuggestionRow({
  query,
  suggestion,
}: {
  readonly query: string;
  readonly suggestion: PromptSuggestion;
}) {
  switch (suggestion.kind) {
    case "channel":
      return <ChannelSuggestion query={query} suggestion={suggestion} />;
    case "member":
      return <MemberSuggestion query={query} suggestion={suggestion} />;
    case "place": {
      const Icon = PLACES[suggestion.place.id].icon;
      return (
        <>
          <SuggestionMenu.Lead>
            <Icon />
          </SuggestionMenu.Lead>
          <SuggestionMenu.Name match={query}>
            {suggestion.place.label}
          </SuggestionMenu.Name>
        </>
      );
    }
    case "agent":
      return (
        <>
          <SuggestionMenu.Lead>
            <AgentIcon harness={suggestion.agent.harness} size={20} />
          </SuggestionMenu.Lead>
          <SuggestionMenu.Name match={query}>
            {suggestion.agent.label}
          </SuggestionMenu.Name>
          {suggestion.agent.detail ? (
            <SuggestionMenu.Detail>
              {suggestion.agent.detail}
            </SuggestionMenu.Detail>
          ) : null}
        </>
      );
    default:
      return (
        <>
          <SuggestionMenu.Lead>
            <ListChecksIcon />
          </SuggestionMenu.Lead>
          <SuggestionMenu.Name match={query}>
            {listTitle(suggestion.list)}
          </SuggestionMenu.Name>
        </>
      );
  }
}
