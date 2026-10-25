import type { ExternalId } from "@avazal/schema/chat-ids";
import type { Inline, TextStyle } from "@avazal/schema/chat-rich-text";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import { MENU_ITEM, MENU_NOTE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { memberSpeaker } from "@/chat/chat-directory";
import { slackDate } from "@/chat/slack-date";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { useUsergroups } from "@/components/chat/directory/use-directory-data";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";
import { MemberLink, MemberName } from "@/components/chat/member-link";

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
const TRIGGER =
  "cursor-pointer rounded-xs underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/30";
const LINK = "text-brand-text underline-offset-2 hover:underline";
const CHIP = "rounded-tile bg-chip px-1 text-ink";

function GroupMention({ groupId }: { readonly groupId: ExternalId }) {
  const group = useUsergroups().data?.usergroups.find(
    (entry) => entry.externalId === groupId
  );
  if (group === undefined) {
    return <span className={MENTION}>@group</span>;
  }
  return (
    <Popover>
      <PopoverTrigger className={cn(MENTION, TRIGGER)}>
        @{group.handle}
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-64 flex-col p-1">
        <p className={MENU_NOTE}>
          {group.name} · {group.memberIds.length}{" "}
          {group.memberIds.length === 1 ? "member" : "members"}
        </p>
        {group.memberIds.map((memberId) => (
          <MemberLink
            className={cn(MENU_ITEM, "hover:no-underline")}
            key={memberId}
            memberId={memberId}
          >
            <MemberAvatar memberId={memberId} />
            <MemberName className="truncate" memberId={memberId} />
          </MemberLink>
        ))}
      </PopoverContent>
    </Popover>
  );
}

function MemberAvatar({ memberId }: { readonly memberId: ExternalId }) {
  const { members } = useChatDirectory();
  return <ChatAvatar size="xs" speaker={memberSpeaker(members, memberId)} />;
}

function ChannelMention({
  conversationExternalId,
}: {
  readonly conversationExternalId: ExternalId;
}) {
  const { conversations } = useChatDirectory();
  const conversation = conversations.get(conversationExternalId);
  if (conversation === undefined) {
    return <span className={MENTION}>#channel</span>;
  }
  return (
    <ChatLink
      className={cn(MENTION, TRIGGER)}
      to={{
        kind: "conversation",
        conversationId: conversation.id,
        threadId: null,
      }}
    >
      #{conversation.name ?? "channel"}
    </ChatLink>
  );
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
        <MemberLink className={MENTION} memberId={inline.memberId}>
          @<MemberName memberId={inline.memberId} />
        </MemberLink>
      );
    case "ConversationMention":
      return (
        <ChannelMention
          conversationExternalId={inline.conversationExternalId}
        />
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
