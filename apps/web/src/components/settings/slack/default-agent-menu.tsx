import type { DefaultAgent } from "@avazal/schema/chat/messages/saved";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useQuery } from "@tanstack/react-query";
import { credentialsQuery } from "@/agents/agents-queries";
import { agentOptions, choiceOf } from "@/agents/composer/agent-choices";
import { AgentMark } from "@/components/agents/agent-mark";
import { LandingMark } from "@/components/landing/landing-mark";
import { ChipPill } from "@/components/pills/chip-pill";

const AVAZAL_MARK = <LandingMark className="size-3" />;

export function DefaultAgentMenu({
  onChange,
  value,
}: {
  readonly onChange: (agent: DefaultAgent) => void;
  readonly value: DefaultAgent | null;
}) {
  const credentials = useQuery(credentialsQuery());
  const options = agentOptions(credentials.data ?? []);
  const picked =
    value === null || value === "avazal"
      ? undefined
      : options.find((option) => option.id === value.credentialId);
  const pickedLead =
    picked === undefined ? null : (
      <AgentMark harness={picked.harness} size={12} />
    );
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          <ChipPill
            aria-label="Default agent"
            chevron
            lead={value === "avazal" ? AVAZAL_MARK : pickedLead}
            render={<button type="button" />}
          />
        }
      >
        {value === null ? "Ask me" : (picked?.name ?? "Avazal")}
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
  );
}
