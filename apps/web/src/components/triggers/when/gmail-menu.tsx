import type { GmailTriggerMailbox } from "@avazal/ledger/schema/trigger";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { PickSub } from "@/components/triggers/when/pick-sub";
import { RemoveSource } from "@/components/triggers/when/remove-source";
import { SourceMark } from "@/components/triggers/when/source-mark";
import { useWhen } from "@/components/triggers/when/when-context";
import { NEW_INBOX_MAIL } from "@/triggers/gmail-trigger";

export function GmailMenu({
  mailbox,
}: {
  readonly mailbox: typeof GmailTriggerMailbox.Type;
}) {
  const { actions } = useWhen();
  return (
    <PickSub
      className="w-60"
      hint={mailbox.email}
      icon={<SourceMark size={14} tag="GmailReceived" />}
      label="Gmail"
    >
      <DropdownMenuItem
        onClick={() =>
          actions.put({ _tag: "GmailReceived", mailboxId: mailbox.id })
        }
      >
        <EnvelopeSimpleIcon />
        <span className="min-w-0 flex-1 truncate">{NEW_INBOX_MAIL}</span>
      </DropdownMenuItem>
      <RemoveSource label="Remove Gmail trigger" tag="GmailReceived" />
    </PickSub>
  );
}
