import type { Inline } from "@avazal/schema/chat/messages/rich-text";
import type { ComponentType } from "react";
import { BroadcastInline } from "@/components/chat/rich/inline/broadcast-inline";
import { CanvasInline } from "@/components/chat/rich/inline/canvas-inline";
import { ChannelInline } from "@/components/chat/rich/inline/channel-inline";
import { ColorInline } from "@/components/chat/rich/inline/color-inline";
import { DateInline } from "@/components/chat/rich/inline/date-inline";
import { EmojiInline } from "@/components/chat/rich/inline/emoji-inline";
import { GroupInline } from "@/components/chat/rich/inline/group-inline";
import type {
  InlineProps,
  InlineTag,
} from "@/components/chat/rich/inline/inline-props";
import { MemberInline } from "@/components/chat/rich/inline/member-inline";
import { TextInline } from "@/components/chat/rich/inline/text-inline";
import { LinkInline } from "@/components/chat/rich/links/link-inline";

const INLINE: { readonly [T in InlineTag]: ComponentType<InlineProps<T>> } = {
  Broadcast: BroadcastInline,
  Canvas: CanvasInline,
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
