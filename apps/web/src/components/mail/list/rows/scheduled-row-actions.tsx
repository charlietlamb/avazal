import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { List } from "@avazal/ui/components/list/list";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { PencilSimpleLineIcon, XIcon } from "@phosphor-icons/react";
import { QuietButton } from "@/components/mail/list/quiet-button";
import { ROW_ICON_BUTTON } from "@/components/mail/list/row-action-style";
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
        <button
          aria-label="Edit"
          className={cn(ROW_ICON_BUTTON, FOCUS_RING)}
          disabled={actions.busy}
          onClick={actions.edit}
          type="button"
        >
          <PencilSimpleLineIcon className="size-3.5" />
        </button>
        <button
          aria-label="Cancel send"
          className={cn(ROW_ICON_BUTTON, FOCUS_RING)}
          disabled={actions.busy}
          onClick={actions.cancel}
          type="button"
        >
          <XIcon className="size-3.5" />
        </button>
      </List.Actions>
    </List.Swap>
  );
}
