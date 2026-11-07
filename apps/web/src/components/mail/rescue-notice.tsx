import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { Notice } from "@avazal/ui/components/notice/notice";
import { ShieldCheckIcon } from "@phosphor-icons/react";
import { useMailActions } from "@/mail/mail-actions";
import { useMailNavigate } from "@/mail/mail-navigation";

export function RescueNotice({ detail }: { readonly detail: ThreadDetail }) {
  const { act } = useMailActions();
  const navigate = useMailNavigate();
  return (
    <Notice
      aria-label="Possibly not spam"
      render={<section />}
      variant="inline"
    >
      <Notice.Text>
        <Notice.Icon render={<ShieldCheckIcon aria-hidden="true" />} />
        Gmail put this in spam, but you've written to {detail.sender.email}{" "}
        before.
      </Notice.Text>
      <Notice.Action
        onClick={() => {
          act(detail.thread.id, "notSpam");
          navigate({ thread: undefined });
        }}
      >
        Not spam
      </Notice.Action>
    </Notice>
  );
}
