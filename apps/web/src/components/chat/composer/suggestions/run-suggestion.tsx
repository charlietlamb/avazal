import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { STATE_LABEL } from "@avazal/schema/agents/runs/describe";
import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { AgentMark } from "@/components/agents/agent-mark";
import type { SuggestionProps } from "@/components/chat/composer/suggestions/suggestion-row";

export function RunSuggestion({
  query,
  suggestion: { run },
}: SuggestionProps<"run">) {
  return (
    <>
      <SuggestionMenu.Lead>
        <AgentMark harness={run.harness} />
      </SuggestionMenu.Lead>
      <SuggestionMenu.Name match={query}>{run.title}</SuggestionMenu.Name>
      <SuggestionMenu.Detail>
        {`${HARNESS_INFO[run.harness].name} · ${STATE_LABEL[run.state]}`}
      </SuggestionMenu.Detail>
    </>
  );
}
