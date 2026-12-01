import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import type { SendAsAliases } from "@avazal/schema/mail/sending/send-as";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FromMailboxItem } from "@/components/mail/compose/from-mailbox-item";
import { MailboxChip } from "@/components/mail/compose/mailbox-chip";
import { aliasLabel } from "@/mail/compose/recipients/send-as";
import { useMailActions } from "@/mail/threads/mail-actions";

export function FromMenu({
  accountId,
  address,
  aliases,
  chosenEmail,
  mailboxes,
  name,
  onFrom,
  onMailbox,
}: {
  readonly accountId: string | undefined;
  readonly address: string;
  readonly aliases: SendAsAliases | null;
  readonly chosenEmail: string;
  readonly mailboxes: readonly InboxMailbox[];
  readonly name: string;
  readonly onFrom: (email: string) => void;
  readonly onMailbox: (id: string) => void;
}) {
  const { connect } = useMailActions();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <MailboxChip
            aria-label="Send from"
            choice
            email={address}
            name={name}
          />
        }
      />
      <DropdownMenuContent className="w-80" sideOffset={4}>
        {mailboxes.length > 1 ? (
          <DropdownMenuGroup>
            {mailboxes.map((mailbox) => (
              <FromMailboxItem
                current={mailbox.id === accountId}
                key={mailbox.id}
                mailbox={mailbox}
                onReconnect={connect}
                onSelect={() => onMailbox(mailbox.id)}
              />
            ))}
          </DropdownMenuGroup>
        ) : null}
        {mailboxes.length > 1 && aliases ? <DropdownMenuSeparator /> : null}
        {aliases ? (
          <DropdownMenuGroup>
            <DropdownMenuLabel>Send as</DropdownMenuLabel>
            {aliases.map((alias) => (
              <DropdownMenuCheckboxItem
                checked={alias.email === chosenEmail}
                key={alias.email}
                onCheckedChange={() => onFrom(alias.email)}
              >
                {aliasLabel(alias)}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
