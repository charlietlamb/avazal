import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Trigger } from "@/ledger/api/contract/trigger";
import { Switch } from "@/ledger/components/controls/switch";
import { OwnerRow } from "@/ledger/features/triggers/owner-row";
import { PropertyRow } from "@/ledger/features/triggers/property-row";
import { TriggerStatusDot } from "@/ledger/features/triggers/trigger-status-dot";
import {
  triggerKeys,
  updateTriggerMutation,
} from "@/ledger/queries/trigger-queries";

const STATUS_LABEL = {
  on: "On",
  failing: "Failing",
  paused: "Paused",
} as const;

const created = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});

export function TriggerProperties({ trigger }: { readonly trigger: Trigger }) {
  const queryClient = useQueryClient();
  const toggle = useMutation({
    ...updateTriggerMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: triggerKeys.all }),
  });
  return (
    <>
      <PropertyRow label="Status">
        <TriggerStatusDot status={trigger.status} />
        {STATUS_LABEL[trigger.status]}
      </PropertyRow>
      <OwnerRow owner={trigger.owner} />
      <PropertyRow label="Repository">{trigger.repository}</PropertyRow>
      <PropertyRow label="Created">
        {created.format(new Date(trigger.createdAt))}
      </PropertyRow>
      <div className="flex h-8 shrink-0 items-center justify-between">
        <label
          className="text-ink-body text-label/4.5"
          htmlFor="trigger-enabled"
        >
          On
        </label>
        <Switch
          checked={trigger.enabled}
          id="trigger-enabled"
          onCheckedChange={(enabled) =>
            toggle.mutate({ id: trigger.id, enabled })
          }
        />
      </div>
    </>
  );
}
