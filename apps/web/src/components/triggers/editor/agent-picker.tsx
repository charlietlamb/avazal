import type { AgentPick } from "@avazal/schema/agents/runs/run";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { Link } from "@tanstack/react-router";
import { type AgentOption, choiceOf } from "@/agents/composer/agent-choices";
import { AgentMark } from "@/components/agents/agent-mark";
import { AgentPill } from "@/components/triggers/pills/agent-pill";

export function AgentPicker({
  onChange,
  options,
  value,
}: {
  readonly onChange: (pick: AgentPick) => void;
  readonly options: readonly AgentOption[];
  readonly value: AgentPick | null;
}) {
  const selected = options.find(({ id }) => id === value?.connectionId);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          <AgentPill
            aria-label="Agent"
            chevron
            harness={selected?.harness ?? null}
            render={<button type="button" />}
          />
        }
      />
      <DropdownMenuContent align="start" className="w-52">
        {options.length === 0 ? (
          <p className={MENU_NOTE}>
            No agent connected.{" "}
            <Link className="text-ink underline" to="/settings/coding-agents">
              Connect one
            </Link>
          </p>
        ) : (
          options.map((option) => (
            <DropdownMenuItem
              key={option.id}
              onClick={() => {
                const { pick } = choiceOf(option, value?.targetId);
                if ("connectionId" in pick) {
                  onChange(pick);
                }
              }}
            >
              <AgentMark harness={option.harness} />
              {option.name}
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
