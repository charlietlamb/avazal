import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { useState } from "react";
import { ConnectCredentialDialog } from "@/components/settings/agents/connect-credential-dialog";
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
      <ConnectCredentialDialog
        defaults={{
          harness: meta.harnessOf(trigger.agent) ?? "claude",
          shared: trigger.scope === "team",
        }}
        onClose={close}
        onConnected={async (key) => {
          await reconnect.mutateAsync(key.id);
          close();
        }}
        open={open}
      />
    </>
  );
}
