import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Trigger } from "@/ledger/api/contract/trigger";
import { Switch } from "@/ledger/components/controls/switch";
import {
  calendarGlyph,
  repoGlyph,
} from "@/ledger/components/icon/glyphs/trigger-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { OwnerRow } from "@/ledger/features/triggers/owner-row";
import { SidebarProperty } from "@/ledger/features/triggers/sidebar-property";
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
      <SidebarProperty
        icon={<TriggerStatusDot status={trigger.status} />}
        label="Status"
      >
        {STATUS_LABEL[trigger.status]}
      </SidebarProperty>
      <OwnerRow owner={trigger.owner} />
      <SidebarProperty
        icon={<Icon glyph={repoGlyph} size={14} />}
        label="Repository"
      >
        {trigger.repository}
      </SidebarProperty>
      <SidebarProperty
        icon={<Icon glyph={calendarGlyph} size={14} />}
        label="Created"
      >
        <span className="text-ink-muted">Created</span>
        {created.format(new Date(trigger.createdAt))}
      </SidebarProperty>
      <div className="mt-3 flex h-8 shrink-0 items-center justify-between">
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
