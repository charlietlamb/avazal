import type { ExternalId } from "@avazal/schema/chat-ids";
import type { Inline, TextStyle } from "@avazal/schema/chat-rich-text";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import {
  PreviewCard,
  PreviewCardContent,
  PreviewCardTrigger,
} from "@avazal/ui/components/preview-card";
import { FLOATING_PANEL, FLOATING_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import {
  CalendarBlankIcon,
  GlobeSimpleIcon,
  HashIcon,
  LockSimpleIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { memberName, memberSpeaker } from "@/chat/chat-directory";
import { profileSearch } from "@/chat/chat-view";
import { parseCrossLink } from "@/chat/cross-link";
import { linkLabel } from "@/chat/link-label";
import { slackDate } from "@/chat/slack-date";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { CrossLinkPill } from "@/components/chat/cross-link-pill";
import { useUsergroups } from "@/components/chat/directory/use-directory-data";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";
import {
  inlinePillClass,
  PILL_ICON,
  PillLabel,
} from "@/components/chat/inline-pill";
import { MemberLink, MemberName } from "@/components/chat/member-link";
import { MentionCard } from "@/components/chat/mention-card";

const styleClass = (style: TextStyle | undefined) =>
  cn(
    style?.bold && "font-bold text-ink",
    style?.italic && "italic",
    style?.underline && "underline underline-offset-3",
    style?.strike && "text-ink-faint line-through",
    style?.code &&
      "inline-block rounded-item bg-chip px-1.25 py-px font-mono text-ink-menu text-xs leading-4.5"
  );

const PILL = inlinePillClass();
const MEMBER_PILL_DELAY_MS = 400;

function MemberAvatar({ memberId }: { readonly memberId: ExternalId }) {
  const { members } = useChatDirectory();
  return <ChatAvatar size="xs" speaker={memberSpeaker(members, memberId)} />;
}

function GroupMention({ groupId }: { readonly groupId: ExternalId }) {
  const { me } = useChatDirectory();
  const group = useUsergroups().data?.usergroups.find(
    (entry) => entry.externalId === groupId
  );
  const pill = cn(PILL, "gap-1");
  if (group === undefined) {
    return (
      <span className={pill}>
        <UsersThreeIcon className={PILL_ICON} weight="bold" />
        <PillLabel>group</PillLabel>
      </span>
    );
  }
  const count = group.memberIds.length;
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`@${group.handle}`}
        className={cn(pill, "cursor-pointer")}
      >
        <UsersThreeIcon className={PILL_ICON} weight="bold" />
        <PillLabel>{group.handle}</PillLabel>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={cn(FLOATING_PANEL, "flex w-60 flex-col")}
      >
        <p className="flex h-6.5 shrink-0 items-center px-2 font-medium text-ink-subtle text-xs leading-4">
          @{group.handle} · {count} {count === 1 ? "member" : "members"}
        </p>
        {group.memberIds.map((memberId) => (
          <MemberLink
            className="flex h-7 shrink-0 items-center gap-2 rounded-item px-2 font-medium text-ink-secondary text-label leading-4 hover:bg-alpha-4 hover:no-underline"
            key={memberId}
            memberId={memberId}
          >
            <MemberAvatar memberId={memberId} />
            <MemberName className="min-w-0 truncate" memberId={memberId} />
            {memberId === me ? (
              <span className="shrink-0 font-normal text-ink-subtle text-xs leading-4">
                you
              </span>
            ) : null}
          </MemberLink>
        ))}
      </PopoverContent>
    </Popover>
  );
}

function ChannelMention({
  conversationExternalId,
}: {
  readonly conversationExternalId: ExternalId;
}) {
  const { conversations } = useChatDirectory();
  const conversation = conversations.get(conversationExternalId);
  const pill = cn(PILL, "gap-1");
  if (conversation === undefined) {
    return (
      <span className={pill}>
        <HashIcon className={PILL_ICON} weight="bold" />
        <PillLabel>channel</PillLabel>
      </span>
    );
  }
  const Icon = conversation.kind === "private" ? LockSimpleIcon : HashIcon;
  return (
    <ChatLink
      aria-label={`#${conversation.name ?? "channel"}`}
      className={pill}
      to={{
        kind: "conversation",
        conversationId: conversation.id,
        threadId: null,
      }}
    >
      <Icon className={PILL_ICON} weight="bold" />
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
      <CalendarBlankIcon className={PILL_ICON} weight="bold" />
      <PillLabel>
        {slackDate(inline.format, inline.at, now, inline.fallback)}
      </PillLabel>
    </time>
  );
}

const HEX = /^#[0-9a-f]{3,8}$/i;

function ColorSwatch({ value }: { readonly value: string }) {
  return (
    <span className={cn(PILL, "pl-1.25")}>
      <span
        className="size-2.5 shrink-0 rounded-xs ring-1 ring-edge ring-inset"
        style={HEX.test(value) ? { backgroundColor: value } : undefined}
      />
      <span className="font-mono font-normal text-xs leading-4.5">{value}</span>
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
  const link = parseCrossLink(url, globalThis.location?.host ?? null);
  if (link !== null) {
    return <CrossLinkPill link={link} />;
  }
  const { label, detail } = linkLabel(url, text);
  return (
    <a
      className={cn(PILL, "max-w-80")}
      href={url}
      rel="noreferrer"
      target="_blank"
      title={url}
    >
      <GlobeSimpleIcon className={PILL_ICON} weight="bold" />
      <PillLabel detail={detail}>{label}</PillLabel>
    </a>
  );
}

function MemberPill({ memberId }: { readonly memberId: ExternalId }) {
  const { me, members } = useChatDirectory();
  return (
    <PreviewCard>
      <PreviewCardTrigger
        delay={MEMBER_PILL_DELAY_MS}
        render={
          <Link
            aria-label={`@${memberName(members, memberId)}`}
            className={cn(
              inlinePillClass(memberId === me ? "attention" : "plain"),
              "cursor-pointer pl-0.75"
            )}
            data-member-link={memberId}
            search={profileSearch(memberId)}
            to="."
          />
        }
      >
        <MemberAvatar memberId={memberId} />
        <MemberName className="min-w-0 truncate" memberId={memberId} />
      </PreviewCardTrigger>
      <PreviewCardContent className={cn(FLOATING_SURFACE, "w-75 rounded-lg")}>
        <MentionCard memberId={memberId} />
      </PreviewCardContent>
    </PreviewCard>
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
        <span className={cn(inlinePillClass("attention"), "px-1.5")}>
          @{inline.range}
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
