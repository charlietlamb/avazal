import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { isFinal } from "@avazal/schema/agents/runs/events";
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

export function RunMenu({
  onCancel,
  run,
}: {
  readonly onCancel: () => void;
  readonly run: RunView;
}) {
  const url = run.externalUrl;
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
          disabled={url === null}
          onClick={() => window.open(url ?? "", "_blank", "noopener")}
        >
          Open in {HARNESS_INFO[run.harness].name}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={isFinal(run.state)} onClick={onCancel}>
          Cancel run
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
