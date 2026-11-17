import type { RunView } from "@avazal/schema/agents/runs/run";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@avazal/ui/components/ui/dialog/dialog";
import { PALETTE_PANEL, SCRIM_BACKDROP } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { isUsable } from "@/agents/agent-labels";
import { credentialsQuery, devicesQuery } from "@/agents/agents-queries";
import { deviceOptions } from "@/agents/composer/device-options";
import type { RunContext } from "@/agents/use-run-context";
import { NewRunConnect } from "@/components/agents/new-run/new-run-connect";
import { NewRunPrompt } from "@/components/agents/new-run/new-run-prompt";

export function NewRunDialog({
  context,
  onClose,
  onStarted,
  open,
}: {
  readonly context?: RunContext;
  readonly onClose: () => void;
  readonly onStarted: (run: RunView) => void;
  readonly open?: boolean;
}) {
  const query = useQuery(credentialsQuery());
  const devices = useQuery(devicesQuery());
  const connected =
    (query.data ?? []).some(isUsable) ||
    deviceOptions(devices.data ?? [], undefined).length > 0;
  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      open={open}
    >
      <DialogContent
        className={cn(
          PALETTE_PANEL,
          "top-1/2 flex w-150 flex-col p-0 sm:max-w-150",
          SCRIM_BACKDROP
        )}
        initialFocus={() => document.getElementById("prompt")}
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">New run</DialogTitle>
        {query.isSuccess && devices.isSuccess && !connected ? (
          <NewRunConnect onClose={onClose} />
        ) : (
          <NewRunPrompt context={context} onStarted={onStarted} />
        )}
      </DialogContent>
    </Dialog>
  );
}
