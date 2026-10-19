import type { SendAsAliases } from "@avazal/schema/send-as";
import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select";
import { SelectContent } from "@avazal/ui/components/ui/select-content";
import { aliasLabel, chosenAlias } from "@/mail/send-as";

export function ComposeFromRow({
  aliases,
  from,
  onFrom,
}: {
  readonly aliases: SendAsAliases;
  readonly from: string | null | undefined;
  readonly onFrom: (email: string) => void;
}) {
  const labels = Object.fromEntries(
    aliases.map((alias) => [alias.email, aliasLabel(alias)])
  );
  return (
    <div className="flex h-11 shrink-0 items-center gap-3 border-border border-b">
      <span className="w-14 shrink-0 text-[13px] text-ink-faint leading-4">
        From
      </span>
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
          className="-ml-2 h-7 max-w-full px-2 font-normal text-[13px] text-ink"
          size="sm"
          variant="ghost"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="min-w-64">
          {aliases.map((alias) => (
            <SelectItem
              className="text-[13px]"
              key={alias.email}
              value={alias.email}
            >
              {aliasLabel(alias)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
