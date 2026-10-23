import { Button } from "@avazal/ui/components/button";
import { ConnectState } from "@/components/shell/connect-state";
import { InboxArt } from "@/components/shell/empty-art";
import { useMailActions } from "@/mail/mail-actions";

export function ConnectPrompt() {
  const { connect } = useMailActions();
  return (
    <ConnectState
      action={
        <Button onClick={connect} size="mail" variant="brand">
          Connect Gmail
        </Button>
      }
      art={<InboxArt />}
      description="Connect Gmail and Avazal sorts what needs a reply, drafts responses in your voice and keeps every thread in sync."
      title="Inbox"
    />
  );
}
