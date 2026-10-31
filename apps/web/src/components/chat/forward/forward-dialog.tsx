import { DialogFrame } from "@avazal/ui/components/dialog-frame";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { useForward } from "@/components/chat/composer/forward-context";
import { ForwardFooter } from "@/components/chat/forward/forward-footer";
import { ForwardNote } from "@/components/chat/forward/forward-note";
import { ForwardQuote } from "@/components/chat/forward/forward-quote";
import { ForwardTarget } from "@/components/chat/forward/forward-target";

export function ForwardDialog() {
  const { actions, state } = useForward();
  const { capabilities } = useChatDirectory();
  const service = capabilities?.linkOut?.label ?? "Slack";
  return (
    <ChatDialog
      onClose={actions.close}
      open
      pending={state.submitting}
      title="Forward message"
      width="picker"
    >
      <ForwardTarget />
      <ForwardQuote />
      <div className="flex flex-col gap-1.5">
        <span className="font-medium text-ink-secondary text-xs">Message</span>
        <ForwardNote />
      </div>
      {state.unconfirmed ? (
        <DialogFrame.Failure
          reason="Check the channel before trying again"
          title={`${service} didn't confirm`}
        />
      ) : null}
      {state.error === null ? null : (
        <DialogFrame.Failure
          reason={state.error}
          title="Couldn't forward the message"
        />
      )}
      <ForwardFooter />
    </ChatDialog>
  );
}
