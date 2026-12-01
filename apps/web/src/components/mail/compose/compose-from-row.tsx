import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import type { SendAsAliases } from "@avazal/schema/mail/sending/send-as";
import { FromField } from "@/components/mail/compose/from-field";
import { FromMenu } from "@/components/mail/compose/from-menu";
import { MailboxChip } from "@/components/mail/compose/mailbox-chip";
import { chosenAlias } from "@/mail/compose/recipients/send-as";

export interface ComposeSender {
  readonly email: string;
  readonly name: string;
}

export function ComposeFromRow({
  accountId,
  aliases,
  from,
  mailboxes,
  onFrom,
  onMailbox,
  sender,
}: {
  readonly accountId: string | undefined;
  readonly aliases: SendAsAliases | null;
  readonly from: string | null | undefined;
  readonly mailboxes: readonly InboxMailbox[];
  readonly onFrom: (email: string) => void;
  readonly onMailbox: (id: string) => void;
  readonly sender: ComposeSender | null;
}) {
  const alias = aliases === null ? null : chosenAlias(aliases, from);
  const address =
    alias?.email ??
    mailboxes.find((mailbox) => mailbox.id === accountId)?.email ??
    sender?.email;
  if (address === undefined) {
    return null;
  }
  const name = alias?.displayName ?? sender?.name ?? address;
  return (
    <FromField>
      {aliases === null && mailboxes.length < 2 ? (
        <MailboxChip email={address} name={name} />
      ) : (
        <FromMenu
          accountId={accountId}
          address={address}
          aliases={aliases}
          chosenEmail={address}
          mailboxes={mailboxes}
          name={name}
          onFrom={onFrom}
          onMailbox={onMailbox}
        />
      )}
    </FromField>
  );
}
