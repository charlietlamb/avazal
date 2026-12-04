import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { TriggerAgent } from "@avazal/schema/ambient/triggers/trigger";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { AgentMark } from "@/components/agents/agent-mark";
import { type MenuRow, PERSONAL_KEY } from "@/triggers/agent-menu";

const MODEL_MARK = "opacity-60 grayscale";

export function AgentMenuRow({
  onChange,
  row,
}: {
  readonly onChange: (agent: TriggerAgent) => void;
  readonly row: MenuRow;
}) {
  switch (row._tag) {
    case "Pick":
      return (
        <DropdownMenuItem
          data-design="agent-menu-row"
          onClick={() => onChange(row.agent)}
        >
          <AgentMark
            className={cn(row.model !== null && MODEL_MARK)}
            harness={row.option.harness}
            size={12}
          />
          <span className="min-w-0 flex-1 truncate font-medium">
            {row.label}
          </span>
          {row.hint === null ? null : (
            <span className={MENU_HINT}>{row.hint}</span>
          )}
          {row.selected ? (
            <CheckIcon aria-label="Selected" className="size-3 text-ink" />
          ) : null}
        </DropdownMenuItem>
      );
    case "Personal":
      return (
        <DropdownMenuItem
          className="h-auto items-start py-1.5"
          data-design="agent-menu-row"
          disabled
        >
          <AgentMark
            className={cn("mt-0.5", MODEL_MARK)}
            harness={row.option.harness}
            size={12}
          />
          <span className="flex min-w-0 flex-col">
            <span className="font-medium">{row.option.name}</span>
            <span className="text-ink-faint text-xs leading-4">
              {PERSONAL_KEY}
            </span>
          </span>
        </DropdownMenuItem>
      );
    default:
      return (
        <DropdownMenuItem
          data-design="agent-menu-row"
          render={
            <Link search={{ connect: true }} to="/w/settings/coding-agents" />
          }
        >
          <AgentMark
            className={cn(row.muted && MODEL_MARK)}
            harness={row.harness}
            size={12}
          />
          <span
            className={cn(
              "min-w-0 flex-1 truncate font-medium",
              row.muted && "text-ink-subtle"
            )}
          >
            {HARNESS_INFO[row.harness].name}
          </span>
          <span className="shrink-0 font-medium text-ink text-xs">Connect</span>
        </DropdownMenuItem>
      );
  }
}
