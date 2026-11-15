import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { MENU_CARET } from "@avazal/ui/lib/popup";
import { CaretRightIcon } from "@phosphor-icons/react";
import { type RefObject, useState } from "react";
import { optionChoice } from "@/agents/composer/agent-choices";
import { AgentMark } from "@/components/agents/agent-mark";
import { useComposerAgentContext } from "@/components/chat/composer/agent/composer-agent-context";
import { ComposerTargetMenu } from "@/components/chat/composer/agent/composer-target-menu";

const IGNORE = () => undefined;

export function ComposerAgentMenu({
  anchor,
}: {
  readonly anchor: RefObject<HTMLElement | null>;
}) {
  const agent = useComposerAgentContext();
  const [row, setRow] = useState<HTMLElement | null>(null);
  if (
    agent === null ||
    agent.state.menu === "closed" ||
    agent.state.menu === "projects"
  ) {
    return null;
  }
  const { menu, options, picks, selected } = agent.state;
  return (
    <SuggestionMenu.Positioner align="end" anchor={anchor} className="w-64">
      <SuggestionMenu.List aria-label="Agents">
        <SuggestionMenu.Label>Cloud</SuggestionMenu.Label>
        {options.map((option) => {
          const choice = option.id === selected?.id ? selected : undefined;
          const nested = option.targets.length > 1;
          const target = (choice ?? optionChoice(option, picks)).target;
          return (
            <SuggestionMenu.Item
              aria-haspopup={nested ? "listbox" : undefined}
              highlighted={choice !== undefined}
              key={option.id}
              onChoose={() =>
                nested
                  ? agent.actions.browse(option)
                  : agent.actions.choose(optionChoice(option, picks).pick)
              }
              onHighlight={IGNORE}
              ref={choice === undefined ? undefined : setRow}
            >
              <SuggestionMenu.Lead>
                <AgentMark harness={option.harness} />
              </SuggestionMenu.Lead>
              <SuggestionMenu.Name>{option.name}</SuggestionMenu.Name>
              {target === null ? null : (
                <SuggestionMenu.Detail className="font-mono">
                  {target.label}
                </SuggestionMenu.Detail>
              )}
              {nested ? (
                <CaretRightIcon aria-hidden="true" className={MENU_CARET} />
              ) : null}
            </SuggestionMenu.Item>
          );
        })}
      </SuggestionMenu.List>
      <SuggestionMenu.Footer>
        <SuggestionMenu.Key keys="⇧⇥">next</SuggestionMenu.Key>
        {(selected?.targets.length ?? 0) > 1 ? (
          <SuggestionMenu.Key keys="→">project</SuggestionMenu.Key>
        ) : null}
        <SuggestionMenu.Key keys="↵">pick</SuggestionMenu.Key>
      </SuggestionMenu.Footer>
      {menu === "targets" && row !== null ? (
        <ComposerTargetMenu agent={agent} anchor={row} nested />
      ) : null}
    </SuggestionMenu.Positioner>
  );
}
