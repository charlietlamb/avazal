import { isFinal, type RunState } from "@avazal/harnesses/schema/run-state";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { DotsThreeIcon } from "@phosphor-icons/react";

export const openExternal = (url: string | null) => {
  if (url !== null) {
    window.open(url, "_blank", "noopener");
  }
};

export function RunMenu({
  onCancel,
  run,
  state,
}: {
  readonly onCancel: () => void;
  readonly run: RunView;
  readonly state: RunState;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <IconButton aria-label="Run actions" look="header">
            <DotsThreeIcon weight="bold" />
          </IconButton>
        }
      />
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuItem
          disabled={run.externalUrl === null}
          onClick={() => openExternal(run.externalUrl)}
        >
          Open in {HARNESS_INFO[run.harness].name}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={isFinal(state)} onClick={onCancel}>
          Cancel run
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
