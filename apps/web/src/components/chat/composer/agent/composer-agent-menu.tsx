import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { MENU_CARET } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon } from "@phosphor-icons/react";
import { Fragment, type RefObject, useState } from "react";
import {
  type AgentOption,
  optionChoice,
} from "@/agents/composer/agent-choices";
import { AgentMark } from "@/components/agents/agent-mark";
import type { ComposerAgentValue } from "@/components/chat/composer/agent/composer-agent-context";
import { ComposerTargetMenu } from "@/components/chat/composer/agent/composer-target-menu";

const IGNORE = () => undefined;

function AgentGroupLabel({
  option,
  previous,
}: {
  readonly option: AgentOption;
  readonly previous: AgentOption | undefined;
}) {
  if (previous !== undefined && previous.kind === option.kind) {
    return null;
  }
  return (
    <SuggestionMenu.Label>
      {option.kind === "device" ? "Computers" : "Cloud"}
    </SuggestionMenu.Label>
  );
}

export function ComposerAgentMenu({
  agent,
  anchor,
}: {
  readonly agent: ComposerAgentValue;
  readonly anchor: RefObject<HTMLElement | null>;
}) {
  const [row, setRow] = useState<HTMLElement | null>(null);
  if (agent.state.menu !== "agents" && agent.state.menu !== "targets") {
    return null;
  }
  const { menu, options, picks, selected } = agent.state;
  return (
    <SuggestionMenu.Positioner align="start" anchor={anchor} className="w-64">
      <SuggestionMenu.List aria-label="Agents">
        {options.map((option, index) => {
          const choice = option.id === selected?.id ? selected : undefined;
          const nested = option.targets.length > 1;
          const offline = option.kind === "device" && !option.online;
          const target = (choice ?? optionChoice(option, picks)).target;
          return (
            <Fragment key={option.id}>
              <AgentGroupLabel option={option} previous={options[index - 1]} />
              <SuggestionMenu.Item
                aria-haspopup={nested ? "listbox" : undefined}
                className={cn(offline && "opacity-50")}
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
                {offline ? (
                  <SuggestionMenu.Detail>
                    Offline · queues
                  </SuggestionMenu.Detail>
                ) : null}
                {target === null ? null : (
                  <SuggestionMenu.Detail className="font-mono">
                    {target.label}
                  </SuggestionMenu.Detail>
                )}
                {nested ? (
                  <CaretRightIcon aria-hidden="true" className={MENU_CARET} />
                ) : null}
              </SuggestionMenu.Item>
            </Fragment>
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
