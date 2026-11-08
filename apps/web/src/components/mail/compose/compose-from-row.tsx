import type { SendAsAliases } from "@avazal/schema/mail/sending/send-as";
import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select/select";
import { SelectContent } from "@avazal/ui/components/ui/select/select-content";
import {
  ComposeField,
  FIELD_LABEL,
} from "@/components/mail/compose/compose-field";
import { aliasLabel, chosenAlias } from "@/mail/compose/recipients/send-as";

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
  if (aliases === null) {
    return sender === null ? null : (
      <ComposeField>
        <span className={FIELD_LABEL}>From</span>
        <span className="truncate text-ink-body text-xs leading-4">
          {sender.name}
        </span>
        <span className="truncate text-ink-faint text-xs leading-4">
          {sender.email}
        </span>
      </ComposeField>
    );
  }
  const labels = Object.fromEntries(
    aliases.map((alias) => [alias.email, aliasLabel(alias)])
  );
  return (
    <ComposeField>
      <span className={FIELD_LABEL}>From</span>
      <Select
        items={labels}
        onValueChange={(next) => {
          if (typeof next === "string") {
            onFrom(next);
          }
        }}
        value={chosenAlias(aliases, from).email}
      >
        <SelectTrigger
          aria-label="Send from"
          className="-ml-2 h-7 max-w-full px-2 font-normal text-ink-body text-xs"
          size="sm"
          variant="ghost"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="min-w-64">
          {aliases.map((alias) => (
            <SelectItem
              className="text-label"
              key={alias.email}
              value={alias.email}
            >
              {aliasLabel(alias)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </ComposeField>
  );
}
