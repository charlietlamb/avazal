import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { MailScreen } from "@/components/mail/shell/mail-screen";
import { startGmailConnect } from "@/errors/show-error-toast";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { useSenderOverride } from "@/mail/compose/recipients/use-sender-override";
import type { ComposeTarget } from "@/mail/data/mail-search";
import { useMailData } from "@/mail/data/use-mail-data";
import { useMailEvents } from "@/mail/data/use-mail-events";
import { useDraftActions } from "@/mail/drafts/use-draft-actions";
import { useMailNavigate } from "@/mail/state/mail-navigation";
import type { MailView } from "@/mail/state/mail-view";
import { useThreadActions } from "@/mail/threads/use-thread-actions";
import { useThreadLabel } from "@/mail/threads/use-thread-label";
import { useReconnectToast } from "@/mail/toasts/use-reconnect-toast";
import { useSendToasts } from "@/mail/toasts/use-send-toasts";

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
