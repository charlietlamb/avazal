import type { Reaction } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { useChatDirectory } from "@/components/chat/chat-context";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";

export function ReactionPills({
  reactions,
}: {
  readonly reactions: readonly Reaction[];
}) {
  const { me } = useChatDirectory();
  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
      {reactions.map((reaction) => {
        const mine = me !== null && reaction.memberIds.includes(me);
        return (
          <span
            className={cn(
              "flex h-5.5 items-center gap-1 rounded-sm px-1.5 text-xs ring-1 ring-inset",
              mine
                ? "bg-alpha-8 text-ink ring-edge"
                : "bg-chip text-ink-secondary ring-border"
            )}
            key={reaction.emoji}
          >
            <EmojiGlyph name={reaction.emoji} />
            <span className="tabular-nums">{reaction.count}</span>
          </span>
        );
      })}
    </div>
  );
}
