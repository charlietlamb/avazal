import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { ConnectCredentialDialog } from "@/components/settings/agents/connect-credential-dialog";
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
      <button
        className={cn(
          buttonVariants({ variant: "hairline", size: "compact-sm" }),
          "relative z-1 shrink-0"
        )}
        onClick={() => setOpen(true)}
        type="button"
      >
        Reconnect
      </button>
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
