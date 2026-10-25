import type { Inline, TextStyle } from "@avazal/schema/chat-rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { memberName } from "@/chat/chat-directory";
import { chatClock } from "@/chat/chat-time";
import { useChatDirectory } from "@/components/chat/chat-context";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";

const styleClass = (style: TextStyle | undefined) =>
  cn(
    style?.bold && "font-semibold text-ink",
    style?.italic && "italic",
    style?.underline && "underline underline-offset-2",
    style?.strike && "line-through",
    style?.code &&
      "rounded-xs bg-chip px-1 py-px font-mono text-ink-secondary text-xs"
  );

const MENTION = "font-medium text-brand-text";
const LINK = "text-brand-text underline-offset-2 hover:underline";

export function RichInline({ inline }: { readonly inline: Inline }) {
  const { conversations, members } = useChatDirectory();
  switch (inline._tag) {
    case "Text":
      return <span className={styleClass(inline.style)}>{inline.text}</span>;
    case "Link":
      return (
        <a
          className={cn(LINK, styleClass(inline.style))}
          href={inline.url}
          rel="noreferrer"
          target="_blank"
        >
          {inline.text ?? inline.url}
        </a>
      );
    case "MemberMention":
      return (
        <span className={MENTION}>@{memberName(members, inline.memberId)}</span>
      );
    case "ConversationMention":
      return (
        <span className={MENTION}>
          #{conversations.get(inline.conversationExternalId)?.name ?? "channel"}
        </span>
      );
    case "GroupMention":
      return <span className={MENTION}>@group</span>;
    case "Broadcast":
      return <span className={MENTION}>@{inline.range}</span>;
    case "Emoji":
      return <EmojiGlyph name={inline.name} />;
    default:
      return (
        <time dateTime={inline.at.toISOString()}>{chatClock(inline.at)}</time>
      );
  }
}
