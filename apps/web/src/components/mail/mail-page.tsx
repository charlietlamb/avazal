import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { MailScreen } from "@/components/mail/mail-screen";
import { startGmailConnect } from "@/errors/show-error-toast";
import { useSessionUser } from "@/lib/auth-session-actions";
import { useMailNavigate } from "@/mail/mail-navigation";
import type { ComposeTarget } from "@/mail/mail-search";
import type { MailView } from "@/mail/mail-view";
import { useDraftActions } from "@/mail/use-draft-actions";
import { useMailData } from "@/mail/use-mail-data";
import { useMailEvents } from "@/mail/use-mail-events";
import { useReconnectToast } from "@/mail/use-reconnect-toast";
import { useSendToasts } from "@/mail/use-send-toasts";
import { useSenderOverride } from "@/mail/use-sender-override";
import { useThreadActions } from "@/mail/use-thread-actions";
import { useThreadLabel } from "@/mail/use-thread-label";

export function MailPage({
  compose,
  sendId,
  threadId,
  view,
}: {
  readonly compose: ComposeTarget | null;
  readonly sendId: OutboxId | null;
  readonly threadId: string | null;
  readonly view: MailView;
}) {
  const now = useMailEvents();
  const navigate = useMailNavigate();
  const user = useSessionUser();
  const { inbox, thread, retry } = useMailData(view, threadId);
  const override = useSenderOverride({
    onSkipped: () => navigate({ thread: undefined }),
  });
  const label = useThreadLabel();
  const drafts = useDraftActions();
  const act = useThreadActions();
  const undoSend = useSendToasts();
  useReconnectToast(
    inbox.status === "ready" ? inbox.page.mailboxes : undefined
  );
  return (
    <MailScreen
      actions={{
        act,
        connect: startGmailConnect,
        drafts,
        overridePending: override.pending,
        retry,
        setLabel: label.setLabel,
        setOverride: override.setOverride,
        undoSend,
      }}
      compose={compose}
      inbox={inbox}
      now={now}
      sendId={sendId}
      thread={thread}
      threadId={threadId}
      user={user}
      view={view}
    />
  );
}
