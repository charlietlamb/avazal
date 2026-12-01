import type { TriggerAgent } from "@avazal/schema/ambient/triggers/trigger";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { CheckIcon, PlusIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";
import { type AgentOption, choiceOf } from "@/agents/composer/agent-choices";
import { AgentIcon } from "@/components/triggers/pills/agent-icon";
import { AgentPill } from "@/components/triggers/pills/agent-pill";

const connectionOf = (agent: TriggerAgent) =>
  agent._tag === "Avazal" ? null : agent;

const CHECK = "size-3 shrink-0 text-ink";

export function AgentPicker({
  footer,
  onChange,
  options,
  trigger,
  value,
}: {
  readonly footer?: ReactNode;
  readonly onChange: (agent: TriggerAgent) => void;
  readonly options: readonly AgentOption[];
  readonly trigger?: ReactElement;
  readonly value: TriggerAgent;
}) {
  const connection = connectionOf(value);
  const selected = options.find(({ id }) => id === connection?.connectionId);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          trigger ?? (
            <AgentPill
              aria-label="Agent"
              chevron
              harness={
                value._tag === "Avazal" ? "avazal" : (selected?.harness ?? null)
              }
              render={<button type="button" />}
            />
          )
        }
      />
      <DropdownMenuContent align="start" className="w-64">
        {options.map((option) => (
          <DropdownMenuItem
            key={option.id}
            onClick={() =>
              onChange({
                _tag: "Connected",
                ...choiceOf(option, connection?.targetId).pick,
              })
            }
          >
            <AgentIcon harness={option.harness} size={12} />
            {option.name}
            <span className={MENU_HINT}>{option.badge}</span>
            {option.id === selected?.id ? (
              <CheckIcon className={CHECK} />
            ) : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          render={
            <Link search={{ connect: true }} to="/settings/coding-agents" />
          }
        >
          <PlusIcon className="size-3 shrink-0 text-ink-faint" />
          <span className="text-ink-muted">Connect an agent…</span>
        </DropdownMenuItem>
        {footer}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
