import { Badge } from "@avazal/ui/components/badge/badge";
import {
  ChatCircleIcon,
  EnvelopeSimpleIcon,
  ListChecksIcon,
} from "@phosphor-icons/react";
import { HashIcon, SharedIcon } from "@/components/chat/chat-icons";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { type Clause, valuesOf } from "@/triggers/trigger-sentence";

const PLACE_ICONS = {
  "@dms": ChatCircleIcon,
  "@email": EnvelopeSimpleIcon,
  "@slack-connect": SharedIcon,
} as const;

const ICON = "size-2.5 shrink-0 text-icon";

const isPlaceToken = (value: string): value is keyof typeof PLACE_ICONS =>
  value in PLACE_ICONS;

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
      const Icon = isPlaceToken(value) ? PLACE_ICONS[value] : HashIcon;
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
