import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { KeyForm } from "@/components/settings/agents/connect/key-form";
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
  const harness = meta.harnessOf(trigger.agent) ?? "claude";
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
      <DialogFrame onClose={close} open={open} width="form">
        <DialogFrame.Header>
          <DialogFrame.Heading>
            <DialogFrame.Title>
              Reconnect {HARNESS_INFO[harness].name}
            </DialogFrame.Title>
            <DialogFrame.Description>
              Avazal checks the key, then stores it encrypted.
            </DialogFrame.Description>
          </DialogFrame.Heading>
          <DialogFrame.Close />
        </DialogFrame.Header>
        {open ? (
          <KeyForm
            harness={harness}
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
