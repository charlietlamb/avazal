import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import type { RefObject } from "react";
import { AgentMark } from "@/components/agents/agent-mark";
import { CheckIcon } from "@/components/chat/chat-icons";
import { useComposerAgentContext } from "@/components/chat/composer/agent/composer-agent-context";

export function ComposerAgentMenu({
  anchor,
}: {
  readonly anchor: RefObject<HTMLElement | null>;
}) {
  const agent = useComposerAgentContext();
  if (agent === null || !agent.state.picking) {
    return null;
  }
  const { choices, selected } = agent.state;
  return (
    <SuggestionMenu.Positioner align="end" anchor={anchor} className="w-72">
      <SuggestionMenu.List aria-label="Agents">
        <SuggestionMenu.Label>Cloud</SuggestionMenu.Label>
        {choices.map((choice) => (
          <SuggestionMenu.Item
            highlighted={choice.key === selected?.key}
            key={choice.key}
            onChoose={() => agent.actions.choose(choice.key)}
            onHighlight={() => undefined}
          >
            <SuggestionMenu.Lead>
              <AgentMark harness={choice.harness} />
            </SuggestionMenu.Lead>
            <SuggestionMenu.Name>{choice.name}</SuggestionMenu.Name>
            {choice.target === null ? null : (
              <SuggestionMenu.Detail className="font-mono">
                {choice.target.label}
              </SuggestionMenu.Detail>
            )}
            {choice.key === selected?.key ? (
              <CheckIcon className="size-3.5 text-ink" />
            ) : null}
          </SuggestionMenu.Item>
        ))}
      </SuggestionMenu.List>
      <SuggestionMenu.Footer>
        <SuggestionMenu.Key keys="⇧⇥">next</SuggestionMenu.Key>
        <SuggestionMenu.Key keys="↵">pick</SuggestionMenu.Key>
        <SuggestionMenu.Key keys="Esc">close</SuggestionMenu.Key>
      </SuggestionMenu.Footer>
    </SuggestionMenu.Positioner>
  );
}
