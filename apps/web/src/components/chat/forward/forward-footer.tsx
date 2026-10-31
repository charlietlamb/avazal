import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useForward } from "@/components/chat/composer/forward-context";

export function ForwardFooter() {
  const { capabilities } = useChatDirectory();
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
      Sends a link. {capabilities?.linkOut?.label ?? "Slack"} shows the preview.
    </DialogFooter>
  );
}
