import type { SendAsAliases } from "@avazal/schema/mail/sending/send-as";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MailboxChip } from "@/components/mail/compose/mailbox-chip";
import { aliasLabel, chosenAlias } from "@/mail/compose/recipients/send-as";

export function FromAliasMenu({
  aliases,
  from,
  onFrom,
}: {
  readonly aliases: SendAsAliases;
  readonly from: string | null | undefined;
  readonly onFrom: (email: string) => void;
}) {
  const chosen = chosenAlias(aliases, from);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <MailboxChip
            aria-label="Send from"
            choice
            email={chosen.email}
            name={chosen.displayName}
          />
        }
      />
      <DropdownMenuContent align="start" className="min-w-64">
        {aliases.map((alias) => (
          <DropdownMenuCheckboxItem
            checked={alias.email === chosen.email}
            key={alias.email}
            onCheckedChange={() => onFrom(alias.email)}
          >
            {aliasLabel(alias)}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
