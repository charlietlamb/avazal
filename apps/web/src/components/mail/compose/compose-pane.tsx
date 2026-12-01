import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { ComposeForm } from "@/components/mail/compose/compose-form";
import type { ComposeSender } from "@/components/mail/compose/compose-from-row";
import { ComposeSaved } from "@/components/mail/compose/compose-saved";
import type { ComposeTarget } from "@/mail/data/mail-search";
import { useMailUiSelect } from "@/mail/state/use-mail-ui";

export function ComposePane({
  compose,
  mailboxes,
  sender,
}: {
  readonly compose: ComposeTarget;
  readonly mailboxes: readonly InboxMailbox[];
  readonly sender: ComposeSender | null;
}) {
  const session = useMailUiSelect((state) => state.compose);
  if (compose === "new" || compose === session.adopted) {
    return (
      <ComposeForm
        draft={null}
        key={`new:${session.count}`}
        mailboxes={mailboxes}
        prefill={session.prefill}
        sender={sender}
      />
    );
  }
  return (
    <ComposeSaved
      id={compose}
      key={compose}
      mailboxes={mailboxes}
      sender={sender}
    />
  );
}
