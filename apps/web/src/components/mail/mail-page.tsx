import { MailScreen } from "@/components/mail/mail-screen";
import { useSessionUserName } from "@/lib/auth-client";
import { useMailNavigate } from "@/mail/mail-navigation";
import type { ComposeTarget } from "@/mail/mail-search";
import type { MailView } from "@/mail/mail-view";
import { useArchive } from "@/mail/use-archive";
import { useConnectGmail } from "@/mail/use-connect-gmail";
import { useDraftActions } from "@/mail/use-draft-actions";
import { useMailData } from "@/mail/use-mail-data";
import { useMailEvents } from "@/mail/use-mail-events";
import { useSenderOverride } from "@/mail/use-sender-override";
import { useThreadLabel } from "@/mail/use-thread-label";

export function MailPage({
  compose,
  threadId,
  view,
}: {
  readonly compose: ComposeTarget | null;
  readonly threadId: string | null;
  readonly view: MailView;
}) {
  const now = useMailEvents();
  const navigate = useMailNavigate();
  const userName = useSessionUserName();
  const { inbox, thread, retry } = useMailData(view, threadId);
  const override = useSenderOverride({
    onSkipped: () => navigate({ thread: undefined }),
  });
  const label = useThreadLabel();
  const gmail = useConnectGmail();
  const drafts = useDraftActions();
  const archive = useArchive();
  return (
    <MailScreen
      actions={{
        archive: archive.archive,
        archiveFailed: archive.failed,
        connect: gmail.connect,
        connectError: gmail.error,
        drafts,
        labelFailed: label.failed,
        overrideFailed: override.failed,
        overridePending: override.pending,
        retry,
        setLabel: label.setLabel,
        setOverride: override.setOverride,
      }}
      compose={compose}
      inbox={inbox}
      now={now}
      thread={thread}
      threadId={threadId}
      userName={userName}
      view={view}
    />
  );
}
