import { Button } from "@avazal/ui/components/buttons/button";
import { EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { GoogleMark } from "@/components/brand/google-mark";
import { PaneState } from "@/components/mail/list/pane-state";
import { useMailActions } from "@/mail/threads/mail-actions";

export function ConnectPrompt() {
  const { connect } = useMailActions();
  return (
    <PaneState
      icon={EnvelopeSimpleIcon}
      line="Avazal sorts the last 30 days and drafts the replies."
      title="Connect your email"
    >
      <Button
        className="h-7.5 gap-2 px-3"
        onClick={connect}
        size="mail"
        variant="default"
      >
        <GoogleMark className="size-3.5" tone="brand" />
        Connect Gmail
      </Button>
    </PaneState>
  );
}
