import type { ExternalId } from "@avazal/schema/chat-ids";
import type { Inline, TextStyle } from "@avazal/schema/chat-rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { memberName } from "@/chat/chat-directory";
import { slackDate } from "@/chat/slack-date";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useUsergroups } from "@/components/chat/directory/use-directory-data";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";

const styleClass = (style: TextStyle | undefined) =>
  cn(
    style?.bold && "font-semibold text-ink",
    style?.italic && "italic",
    style?.underline && "underline underline-offset-2",
    style?.strike && "line-through",
    style?.code &&
      "rounded-tile bg-chip px-1 py-px font-mono text-ink-body text-xs leading-4.5"
  );

const MENTION = "font-medium text-brand-text";
const LINK = "text-brand-text underline-offset-2 hover:underline";
const CHIP = "rounded-tile bg-chip px-1 text-ink";

function GroupMention({ groupId }: { readonly groupId: ExternalId }) {
  const group = useUsergroups().data?.usergroups.find(
    (entry) => entry.externalId === groupId
  );
  return <span className={MENTION}>@{group?.handle ?? "group"}</span>;
}

function SlackDate({
  inline,
}: {
  readonly inline: Extract<Inline, { readonly _tag: "Date" }>;
}) {
  const { now } = useChatDirectory();
  return (
    <time className={CHIP} dateTime={inline.at.toISOString()}>
      {slackDate(inline.format, inline.at, now, inline.fallback)}
    </time>
  );
}

const HEX = /^#[0-9a-f]{3,8}$/i;

function ColorSwatch({ value }: { readonly value: string }) {
  return (
    <span className={cn(CHIP, "inline-flex items-center gap-1 align-bottom")}>
      <span
        className="size-2.5 shrink-0 rounded-xs ring-1 ring-border ring-inset"
        style={HEX.test(value) ? { backgroundColor: value } : undefined}
      />
      <span className="font-mono text-xs leading-5">{value}</span>
    </span>
  );
}

export function RichInline({
  inline,
  jumbo = false,
}: {
  readonly inline: Inline;
  readonly jumbo?: boolean;
}) {
  const { conversations, members } = useChatDirectory();
  switch (inline._tag) {
    case "Text":
      return <span className={styleClass(inline.style)}>{inline.text}</span>;
    case "Link":
      return (
        <a
          className={cn(
            LINK,
            styleClass(inline.style),
            inline.style?.bold && "font-medium text-brand-text"
          )}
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
      return <GroupMention groupId={inline.groupId} />;
    case "Broadcast":
      return <span className={MENTION}>@{inline.range}</span>;
    case "Emoji":
      return (
        <EmojiGlyph
          jumbo={jumbo}
          name={inline.name}
          skinTone={inline.skinTone}
        />
      );
    case "Color":
      return <ColorSwatch value={inline.value} />;
    default:
      return <SlackDate inline={inline} />;
  }
}
