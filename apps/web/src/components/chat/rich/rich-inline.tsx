import type { Inline } from "@avazal/schema/chat/messages/rich-text";
import type { ComponentType } from "react";
import { BroadcastInline } from "@/components/chat/rich/broadcast-inline";
import { ChannelInline } from "@/components/chat/rich/channel-inline";
import { ColorInline } from "@/components/chat/rich/color-inline";
import { DateInline } from "@/components/chat/rich/date-inline";
import { EmojiInline } from "@/components/chat/rich/emoji-inline";
import { GroupInline } from "@/components/chat/rich/group-inline";
import type {
  InlineProps,
  InlineTag,
} from "@/components/chat/rich/inline-props";
import { LinkInline } from "@/components/chat/rich/link-inline";
import { MemberInline } from "@/components/chat/rich/member-inline";
import { TextInline } from "@/components/chat/rich/text-inline";

const INLINE: { readonly [T in InlineTag]: ComponentType<InlineProps<T>> } = {
  Broadcast: BroadcastInline,
  Color: ColorInline,
  ConversationMention: ChannelInline,
  Date: DateInline,
  Emoji: EmojiInline,
  GroupMention: GroupInline,
  Link: LinkInline,
  MemberMention: MemberInline,
  Text: TextInline,
};

export function RichInline({ inline }: { readonly inline: Inline }) {
  const View = INLINE[inline._tag] as ComponentType<InlineProps<InlineTag>>;
  return <View inline={inline} />;
}
