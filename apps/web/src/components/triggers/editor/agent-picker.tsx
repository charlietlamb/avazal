import type {
  TriggerAgent,
  TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { Fragment, type ReactElement, type ReactNode } from "react";
import type { AgentOption } from "@/agents/composer/agent-choices";
import { AgentMark } from "@/components/agents/agent-mark";
import { AgentMenuRow } from "@/components/triggers/editor/agent-menu-row";
import { AgentPill } from "@/components/triggers/pills/agent-pill";
import { agentMenu } from "@/triggers/agent-menu";

export function AgentPicker({
  footer,
  onChange,
  options,
  scope,
  trigger,
  value,
}: {
  readonly footer?: ReactNode;
  readonly onChange: (agent: TriggerAgent) => void;
  readonly options: readonly AgentOption[];
  readonly scope: TriggerScope;
  readonly trigger?: ReactElement;
  readonly value: TriggerAgent;
}) {
  const selected =
    value._tag === "Connected"
      ? options.find(({ id }) => id === value.connectionId)
      : undefined;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          trigger ?? (
            <AgentPill
              aria-label="Agent"
              chevron
              harness={selected?.harness ?? null}
              render={<button type="button" />}
            />
          )
        }
      />
      <DropdownMenuContent
        align="start"
        className="w-66"
        data-design="agent-menu"
      >
        {agentMenu(options, value, scope).map((group, index) => (
          <Fragment key={group.key}>
            {index === 0 ? null : <DropdownMenuSeparator />}
            <DropdownMenuGroup>
              {group.label === null ? null : (
                <DropdownMenuLabel className="gap-1.5 text-ink-faint">
                  {group.harness === null ? null : (
                    <AgentMark harness={group.harness} size={12} />
                  )}
                  {group.label}
                </DropdownMenuLabel>
              )}
              {group.rows.map((row) => (
                <AgentMenuRow key={row.key} onChange={onChange} row={row} />
              ))}
            </DropdownMenuGroup>
          </Fragment>
        ))}
        {footer}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
