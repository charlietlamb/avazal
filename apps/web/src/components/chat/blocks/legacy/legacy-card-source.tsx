import type { Card } from "@avazal/schema/chat/messages/message";
import { clock12, dayLabel } from "@avazal/ui/lib/time/time-label";
import { cardFooter } from "@/chat/app-content/legacy-card-view";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { SourceIcon } from "@/components/chat/sources/source-icon";
import { ContactAvatar } from "@/contacts/contact-avatar";

export function LegacyCardSource({
  card,
  sender,
}: {
  readonly card: typeof Card.Type;
  readonly sender: string | null;
}) {
  const { now } = useChatDirectory();
  const at = card.at ?? null;
  const rest = cardFooter(
    card,
    sender,
    at === null ? null : `${dayLabel(at, now)} at ${clock12(at)}`
  );
  const icon = card.footerIconUrl ?? null;
  if (card.authorName === null && rest === "") {
    return null;
  }
  return (
    <span className="flex h-5 min-w-0 items-center gap-1.5 text-label">
      {card.authorName === null ? null : (
        <>
          <ContactAvatar
            className="shrink-0 rounded-tile"
            email={card.authorName}
            image={card.authorIconUrl}
            name={card.authorName}
            size={16}
          />
          <span className="shrink-0 text-ink-muted">{card.authorName}</span>
        </>
      )}
      {card.authorName === null && icon !== null ? (
        <SourceIcon className="size-3.5 rounded-xs" url={icon} />
      ) : null}
      {rest === "" ? null : (
        <span className="truncate text-ink-subtle">
          {card.authorName === null ? rest : `· ${rest}`}
        </span>
      )}
    </span>
  );
}
