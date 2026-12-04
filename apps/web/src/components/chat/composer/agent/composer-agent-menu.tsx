import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { MENU_CARET } from "@avazal/ui/lib/popup";
import { CaretRightIcon, PlusIcon } from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import { type RefObject, useState } from "react";
import { accessTone } from "@/agents/agent-labels";
import { optionChoice } from "@/agents/composer/agent-choices";
import { AgentMark } from "@/components/agents/agent-mark";
import { StatusLabel } from "@/components/agents/status-label";
import type { ComposerAgentValue } from "@/components/chat/composer/agent/composer-agent-context";
import { ComposerTargetMenu } from "@/components/chat/composer/agent/composer-target-menu";

const IGNORE = () => undefined;

export function ComposerAgentMenu({
  agent,
  anchor,
}: {
  readonly agent: ComposerAgentValue;
  readonly anchor: RefObject<HTMLElement | null>;
}) {
  const [row, setRow] = useState<HTMLElement | null>(null);
  const navigate = useNavigate();
  if (agent.state.menu !== "agents" && agent.state.menu !== "targets") {
    return null;
  }
  const { menu, options, picks, selected } = agent.state;
  return (
    <SuggestionMenu.Positioner align="start" anchor={anchor} className="w-86">
      <SuggestionMenu.List aria-label="Agents">
        <SuggestionMenu.Label>Cloud</SuggestionMenu.Label>
        {options.map((option) => {
          const choice = option.id === selected?.id ? selected : undefined;
          const nested = option.targets.length > 1;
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
              <SuggestionMenu.Detail>
                <StatusLabel tone={accessTone(option.access)}>
                  {option.badge}
                </StatusLabel>
              </SuggestionMenu.Detail>
              {nested ? (
                <CaretRightIcon aria-hidden="true" className={MENU_CARET} />
              ) : null}
            </SuggestionMenu.Item>
          );
        })}
        <SuggestionMenu.Separator />
        <SuggestionMenu.Item
          highlighted={false}
          onChoose={() => {
            agent.actions.close();
            navigate({
              to: "/w/settings/coding-agents",
              search: { connect: true },
            }).catch(IGNORE);
          }}
          onHighlight={IGNORE}
        >
          <SuggestionMenu.Lead>
            <PlusIcon aria-hidden="true" />
          </SuggestionMenu.Lead>
          <SuggestionMenu.Name className="text-ink-muted">
            Connect an agent…
          </SuggestionMenu.Name>
        </SuggestionMenu.Item>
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
