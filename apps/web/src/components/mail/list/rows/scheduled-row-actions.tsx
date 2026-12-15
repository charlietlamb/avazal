import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { List } from "@avazal/ui/components/list/list";
import { PencilSimpleLineIcon, XIcon } from "@phosphor-icons/react";
import { QuietButton } from "@/components/mail/list/quiet-button";
import { RowIconButton } from "@/components/mail/list/row-icon-button";
import { useScheduledActions } from "@/mail/sending/schedule/use-scheduled-actions";

export function ScheduledRowActions({ id }: { readonly id: OutboxId }) {
  const actions = useScheduledActions(id, { closeReader: false });
  return (
    <List.Swap>
      <List.Actions className="h-6 gap-0.5" data-design="row-actions">
        <QuietButton
          disabled={actions.busy}
          onClick={actions.sendNow}
          size="compact-sm"
        >
          Send now
        </QuietButton>
        <RowIconButton
          aria-label="Edit"
          disabled={actions.busy}
          onClick={actions.edit}
        >
          <PencilSimpleLineIcon className="size-3.5" />
        </RowIconButton>
        <RowIconButton
          aria-label="Cancel send"
          disabled={actions.busy}
          onClick={actions.cancel}
        >
          <XIcon className="size-3.5" />
        </RowIconButton>
      </List.Actions>
    </List.Swap>
  );
}
