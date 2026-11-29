import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import type { ComponentProps } from "react";
import { CheckIcon } from "@/components/chat/chat-icons";
import type { ComposerAgentValue } from "@/components/chat/composer/agent/composer-agent-context";

const IGNORE = () => undefined;

export function ComposerTargetMenu({
  agent,
  anchor,
  nested,
}: {
  readonly agent: ComposerAgentValue;
  readonly anchor: ComponentProps<typeof SuggestionMenu.Positioner>["anchor"];
  readonly nested: boolean;
}) {
  const { selected } = agent.state;
  if (selected === undefined) {
    return null;
  }
  const label = `${HARNESS_INFO[selected.harness].name} projects`;
  return (
    <SuggestionMenu.Positioner
      anchor={anchor}
      className="w-56"
      side={nested ? "right" : "top"}
    >
      <SuggestionMenu.List aria-label={label}>
        <SuggestionMenu.Label>{label}</SuggestionMenu.Label>
        {selected.targets.map((target) => {
          const chosen = target.id === selected.target?.id;
          return (
            <SuggestionMenu.Item
              highlighted={chosen}
              key={target.id}
              onChoose={() =>
                agent.actions.choose({
                  connectionId: selected.id,
                  targetId: target.id,
                })
              }
              onHighlight={IGNORE}
            >
              <SuggestionMenu.Name className="font-mono">
                {target.label}
              </SuggestionMenu.Name>
              {chosen ? <CheckIcon className="size-3.5 text-ink" /> : null}
            </SuggestionMenu.Item>
          );
        })}
      </SuggestionMenu.List>
      <SuggestionMenu.Footer>
        {nested ? (
          <SuggestionMenu.Key keys="←">back</SuggestionMenu.Key>
        ) : (
          <SuggestionMenu.Key keys="⇧⇥">next</SuggestionMenu.Key>
        )}
        <SuggestionMenu.Key keys="↵">pick</SuggestionMenu.Key>
      </SuggestionMenu.Footer>
    </SuggestionMenu.Positioner>
  );
}
