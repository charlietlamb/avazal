import type { ExternalId } from "@avazal/schema/chat-ids";
import type { Inline, TextStyle } from "@avazal/schema/chat-rich-text";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import { MENU_ITEM, MENU_NOTE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import {
  CalendarBlankIcon,
  GlobeSimpleIcon,
  HashIcon,
  LockSimpleIcon,
  MegaphoneSimpleIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import { memberName, memberSpeaker } from "@/chat/chat-directory";
import { linkLabel } from "@/chat/link-label";
import { slackDate } from "@/chat/slack-date";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { useUsergroups } from "@/components/chat/directory/use-directory-data";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";
import { inlinePillClass, PillLabel } from "@/components/chat/inline-pill";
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

const PILL = inlinePillClass();
const MUTED_ICON = "text-icon";

function GroupMention({ groupId }: { readonly groupId: ExternalId }) {
  const group = useUsergroups().data?.usergroups.find(
    (entry) => entry.externalId === groupId
  );
  if (group === undefined) {
    return (
      <span className={PILL}>
        <UsersThreeIcon className={MUTED_ICON} weight="bold" />
        <PillLabel>group</PillLabel>
      </span>
    );
  }
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`@${group.handle}`}
        className={cn(PILL, "cursor-pointer")}
      >
        <UsersThreeIcon className={MUTED_ICON} weight="bold" />
        <PillLabel>{group.handle}</PillLabel>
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
    return (
      <span className={PILL}>
        <HashIcon className={MUTED_ICON} weight="bold" />
        <PillLabel>channel</PillLabel>
      </span>
    );
  }
  const Icon = conversation.kind === "private" ? LockSimpleIcon : HashIcon;
  return (
    <ChatLink
      aria-label={`#${conversation.name ?? "channel"}`}
      className={PILL}
      to={{
        kind: "conversation",
        conversationId: conversation.id,
        threadId: null,
      }}
    >
      <Icon className={MUTED_ICON} weight="bold" />
      <PillLabel>{conversation.name ?? "channel"}</PillLabel>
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
    <time className={PILL} dateTime={inline.at.toISOString()}>
      <CalendarBlankIcon className="text-brand-text" weight="bold" />
      <PillLabel>
        {slackDate(inline.format, inline.at, now, inline.fallback)}
      </PillLabel>
    </time>
  );
}

const HEX = /^#[0-9a-f]{3,8}$/i;

function ColorSwatch({ value }: { readonly value: string }) {
  return (
    <span className={PILL}>
      <span
        className="size-2.5 shrink-0 rounded-xs ring-1 ring-border ring-inset"
        style={HEX.test(value) ? { backgroundColor: value } : undefined}
      />
      <span className="font-mono font-normal text-xs leading-5">{value}</span>
    </span>
  );
}

function LinkPill({
  text,
  url,
}: {
  readonly text: string | null;
  readonly url: string;
}) {
  const { label, detail } = linkLabel(url, text);
  return (
    <a
      className={cn(PILL, "max-w-80")}
      href={url}
      rel="noreferrer"
      target="_blank"
      title={url}
    >
      <GlobeSimpleIcon className={MUTED_ICON} weight="bold" />
      <PillLabel detail={detail}>{label}</PillLabel>
    </a>
  );
}

function MemberPill({ memberId }: { readonly memberId: ExternalId }) {
  const { me, members } = useChatDirectory();
  return (
    <MemberLink
      className={cn(
        inlinePillClass(memberId === me ? "attention" : "plain"),
        "pl-0.75"
      )}
      label={`@${memberName(members, memberId)}`}
      memberId={memberId}
    >
      <MemberAvatar memberId={memberId} />
      <MemberName className="min-w-0 truncate" memberId={memberId} />
    </MemberLink>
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
      return <LinkPill text={inline.text ?? null} url={inline.url} />;
    case "MemberMention":
      return <MemberPill memberId={inline.memberId} />;
    case "ConversationMention":
      return (
        <ChannelMention
          conversationExternalId={inline.conversationExternalId}
        />
      );
    case "GroupMention":
      return <GroupMention groupId={inline.groupId} />;
    case "Broadcast":
      return (
        <span className={inlinePillClass("attention")}>
          <MegaphoneSimpleIcon aria-hidden weight="bold" />
          <span className="sr-only">@</span>
          <PillLabel>{inline.range}</PillLabel>
        </span>
      );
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
