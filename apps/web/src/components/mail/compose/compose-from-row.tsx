import type { SendAsAliases } from "@avazal/schema/mail/sending/send-as";
import { FromAliasMenu } from "@/components/mail/compose/from-alias-menu";
import { FromField } from "@/components/mail/compose/from-field";
import { MailboxChip } from "@/components/mail/compose/mailbox-chip";

export interface ComposeSender {
  readonly email: string;
  readonly name: string;
}

export function ComposeFromRow({
  aliases,
  from,
  onFrom,
  sender,
}: {
  readonly aliases: SendAsAliases | null;
  readonly from: string | null | undefined;
  readonly onFrom: (email: string) => void;
  readonly sender: ComposeSender | null;
}) {
  if (aliases !== null) {
    return (
      <FromField>
        <FromAliasMenu aliases={aliases} from={from} onFrom={onFrom} />
      </FromField>
    );
  }
  return sender === null ? null : (
    <FromField>
      <MailboxChip email={sender.email} name={sender.name} />
    </FromField>
  );
}
