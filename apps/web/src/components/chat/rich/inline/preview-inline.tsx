import {
  type Inline,
  inlineText,
} from "@avazal/schema/chat/messages/rich-text";
import { EmojiGlyph } from "@/components/chat/emoji/emoji-glyph";
import { MemberName } from "@/components/chat/members/member-name";

export function PreviewInline({ inline }: { readonly inline: Inline }) {
  switch (inline._tag) {
    case "Emoji":
      return (
        <EmojiGlyph
          name={inline.name}
          skinTone={inline.skinTone}
          url={inline.url}
        />
      );
    case "MemberMention":
      return (
        <>
          @<MemberName memberId={inline.memberId} />
        </>
      );
    default:
      return inlineText(inline);
  }
}
