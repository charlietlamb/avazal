import { ComposeIcon } from "@/components/icons/app-icons";
import { StripTab } from "@/components/tabs/strip/strip-tab";
import { EnvelopeMark } from "@/components/tabs/tab-icons";
import { useMailNavigate } from "@/mail/state/mail-navigation";
import { displaySubject } from "@/mail/threads/thread-row-text";

export interface OpenSend {
  readonly ownerEmail: string;
  readonly ownerName: string;
  readonly subject: string;
}

export function DraftTabs({
  composing,
  send,
}: {
  readonly composing: boolean;
  readonly send: OpenSend | null;
}) {
  const navigate = useMailNavigate();
  return (
    <>
      {send === null ? null : (
        <StripTab
          active
          onClose={() => navigate({ send: undefined })}
          view={{
            design: "thread-tab",
            indicator: null,
            markRead: null,
            title: displaySubject(send.subject),
            link: null,
            mark: <EnvelopeMark />,
          }}
        />
      )}
      {composing ? (
        <StripTab
          active
          fit
          onClose={() => navigate({ compose: undefined })}
          view={{
            design: "compose-tab",
            indicator: null,
            markRead: null,
            title: "New email",
            link: null,
            mark: <ComposeIcon />,
          }}
        />
      ) : null}
    </>
  );
}
