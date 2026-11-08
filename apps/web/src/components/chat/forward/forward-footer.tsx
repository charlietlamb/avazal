import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useForward } from "@/components/chat/composer/forward/forward-context";
import { useServiceLabel } from "@/components/chat/shell/chat-context";

export function ForwardFooter() {
  const service = useServiceLabel() ?? "Slack";
  const { actions, state } = useForward();
  return (
    <DialogFooter
      disabled={state.target === null || state.unconfirmed}
      label="Forward message"
      onCancel={actions.close}
      onConfirm={actions.submit}
      pending={state.submitting}
      pendingLabel="Forwarding…"
    >
      Sends a link. {service} shows the preview.
    </DialogFooter>
  );
}
