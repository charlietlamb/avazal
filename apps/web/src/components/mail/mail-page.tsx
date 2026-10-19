import type { Tab } from "@avazal/schema/mail-ai";
import { MailScreen } from "@/components/mail/mail-screen";
import { connectGmail, useSessionUserName } from "@/lib/auth-client";
import { useMailNavigate } from "@/mail/mail-navigation";
import { useMailData } from "@/mail/use-mail-data";
import { useMailEvents } from "@/mail/use-mail-events";
import { useSenderOverride } from "@/mail/use-sender-override";

export function MailPage({
  tab,
  threadId,
}: {
  readonly tab: Tab;
  readonly threadId: string | null;
}) {
  const now = useMailEvents();
  const navigate = useMailNavigate();
  const userName = useSessionUserName();
  const { inbox, thread, retry } = useMailData(tab, threadId);
  const override = useSenderOverride({
    onSkipped: () => navigate({ thread: undefined }),
  });
  return (
    <MailScreen
      actions={{
        connect: connectGmail,
        overrideFailed: override.failed,
        overridePending: override.pending,
        retry,
        setOverride: override.setOverride,
      }}
      inbox={inbox}
      now={now}
      tab={tab}
      thread={thread}
      threadId={threadId}
      userName={userName}
    />
  );
}
