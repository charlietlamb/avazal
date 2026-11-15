import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { GoogleReviewNote } from "@/components/onboarding/google-review-note";
import { InboxArt } from "@/components/shell/empty-art";
import { useMailActions } from "@/mail/threads/mail-actions";

export function ConnectPrompt() {
  const { connect } = useMailActions();
  return (
    <EmptyState variant="connect">
      <EmptyState.Icon>
        <InboxArt />
      </EmptyState.Icon>
      <EmptyState.Content>
        <EmptyState.Title>Inbox</EmptyState.Title>
        <EmptyState.Description>
          Connect Gmail and Avazal sorts what needs a reply, drafts responses in
          your voice and keeps every thread in sync.
        </EmptyState.Description>
      </EmptyState.Content>
      <EmptyState.Actions>
        <Button onClick={connect} size="mail" variant="brand">
          Connect Gmail
        </Button>
      </EmptyState.Actions>
      <GoogleReviewNote className="max-w-80 text-center" />
    </EmptyState>
  );
}
