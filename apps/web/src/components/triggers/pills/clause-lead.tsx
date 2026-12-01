import { Badge } from "@avazal/ui/components/badge/badge";
import { ListChecksIcon } from "@phosphor-icons/react";
import { HashIcon } from "@/components/chat/chat-icons";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { isPlaceToken, PLACES } from "@/triggers/places";
import { type Clause, valuesOf } from "@/triggers/trigger-sentence";

const ICON = "size-2.5 shrink-0 text-icon";

export function ClauseLead({
  clause,
  label,
}: {
  readonly clause: Clause;
  readonly label: string;
}) {
  const first = clause.filters[0];
  const value = first === undefined ? undefined : valuesOf(first)[0];
  if (value === undefined) {
    return null;
  }
  switch (clause.key) {
    case "kind":
      return first?.fieldId === "priority" ? (
        <Badge
          className={value === "urgent" ? "bg-destructive" : undefined}
          variant="dot"
        />
      ) : null;
    case "where": {
      const Icon = isPlaceToken(value) ? PLACES[value].icon : HashIcon;
      return <Icon className={ICON} />;
    }
    case "item":
      return <ListChecksIcon className={ICON} />;
    case "from":
      return (
        <ContactAvatar
          className="size-3 rounded-[3px]"
          email={value}
          name={label}
          size={16}
        />
      );
    default:
      return null;
  }
}
