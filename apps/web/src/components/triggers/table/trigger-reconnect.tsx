import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useState } from "react";
import { ConnectKeyStep } from "@/components/settings/agents/connect/connect-key-step";
import { TriggerRowButton } from "@/components/triggers/table/trigger-row-button";
import { useReconnectTrigger } from "@/triggers/triggers-queries";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

export function TriggerReconnect({
  meta,
  trigger,
}: {
  readonly meta: TriggerMeta;
  readonly trigger: Trigger;
}) {
  const [open, setOpen] = useState(false);
  const reconnect = useReconnectTrigger(trigger);
  const close = () => setOpen(false);
  return (
    <>
      <TriggerRowButton onClick={() => setOpen(true)}>
        Reconnect
      </TriggerRowButton>
      <DialogFrame onClose={close} open={open} width="form">
        {open ? (
          <ConnectKeyStep
            backLabel="Cancel"
            harness={meta.harnessOf(trigger.agent) ?? "claude"}
            onBack={close}
            onConnected={async (key) => {
              await reconnect.mutateAsync(key.id);
              close();
            }}
            shared={trigger.scope === "team"}
          />
        ) : null}
      </DialogFrame>
    </>
  );
}
