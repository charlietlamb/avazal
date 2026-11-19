import type { Card } from "@avazal/schema/chat/messages/message";
import { clock12, dayLabel } from "@avazal/ui/lib/time/time-label";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { SourceIcon } from "@/components/chat/sources/source-icon";

export const legacyFooter = (card: typeof Card.Type, now: Date) => {
  const at = card.at ?? null;
  const stamp = at === null ? null : `${dayLabel(at, now)} at ${clock12(at)}`;
  return [card.footer, stamp].filter(Boolean).join(" · ");
};

export function LegacyCardSource({
  card,
}: {
  readonly card: typeof Card.Type;
}) {
  const { now } = useChatDirectory();
  const rest = legacyFooter(card, now);
  if (card.authorName === null && rest === "") {
    return null;
  }
  return (
    <span className="flex h-5 min-w-0 items-center gap-1.5 text-label">
      {card.authorIconUrl || card.footerIconUrl ? (
        <SourceIcon
          className="size-3.5 rounded-xs"
          url={card.authorIconUrl ?? card.footerIconUrl ?? null}
        />
      ) : null}
      {card.authorName === null ? null : (
        <span className="shrink-0 text-ink-muted">{card.authorName}</span>
      )}
      {rest === "" ? null : (
        <span className="truncate text-ink-subtle">
          {card.authorName === null ? rest : `· ${rest}`}
        </span>
      )}
    </span>
  );
}
