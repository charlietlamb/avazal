import { ContactAvatar } from "@/components/mail/contact-avatar";
import { ComposeIcon } from "@/components/mail/nav-icons";
import { StripTab } from "@/components/tabs/strip-tab";
import { useMailNavigate } from "@/mail/mail-navigation";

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
            title: send.subject || "(no subject)",
            link: null,
            mark: (
              <ContactAvatar
                className="rounded-tile"
                email={send.ownerEmail}
                name={send.ownerName}
                owner
                size="xs"
              />
            ),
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
            title: "New email",
            link: null,
            mark: <ComposeIcon />,
          }}
        />
      ) : null}
    </>
  );
}
