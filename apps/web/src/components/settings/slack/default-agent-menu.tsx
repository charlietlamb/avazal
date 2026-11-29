import type { DefaultAgent } from "@avazal/schema/chat/messages/saved";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { WarningCircleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { credentialsQuery } from "@/agents/agents-queries";
import { agentOptions, choiceOf } from "@/agents/composer/agent-choices";
import { AgentMark } from "@/components/agents/agent-mark";
import { LandingMark } from "@/components/landing/landing-mark";
import { ChipPill } from "@/components/pills/chip-pill";
import {
  type DefaultAgentView,
  defaultAgentView,
} from "@/components/settings/slack/default-agent-view";

const AVAZAL_MARK = <LandingMark className="size-3" />;

const leadOf = (view: DefaultAgentView): ReactNode => {
  switch (view._tag) {
    case "Avazal":
      return AVAZAL_MARK;
    case "Agent":
      return <AgentMark harness={view.option.harness} size={12} />;
    case "Missing":
      return <WarningCircleIcon className="size-3 text-ink-faint" />;
    default:
      return null;
  }
};

export function DefaultAgentMenu({
  onChange,
  value,
}: {
  readonly onChange: (agent: DefaultAgent) => void;
  readonly value: DefaultAgent | null;
}) {
  const credentials = useQuery(credentialsQuery());
  const options = agentOptions(credentials.data ?? []);
  const view = defaultAgentView(value, options);
  return (
    <SkeletonScope loading={credentials.data === undefined}>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          render={
            <ChipPill
              aria-label="Default agent"
              chevron
              lead={leadOf(view)}
              render={<button type="button" />}
            />
          }
        >
          {view.label}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onClick={() => onChange("avazal")}>
            {AVAZAL_MARK}
            Avazal
          </DropdownMenuItem>
          {options.map((option) => (
            <DropdownMenuItem
              key={option.id}
              onClick={() => onChange(choiceOf(option, null).pick)}
            >
              <AgentMark harness={option.harness} />
              {option.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </SkeletonScope>
  );
}
