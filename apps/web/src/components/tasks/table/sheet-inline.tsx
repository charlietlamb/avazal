import type { Inline } from "@avazal/schema/chat/messages/rich-text";
import { memberName } from "@/chat/directory/chat-directory";
import { RichInline } from "@/components/chat/rich/inline/rich-inline";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { splitLongIds, withoutProtocol } from "@/tasks/links/long-ids";

function SheetText({ text }: { readonly text: string }) {
  return splitLongIds(text).map((segment, index) =>
    segment.id ? (
      <span
        className="font-mono text-xs leading-4.5"
        key={`${index}:${segment.text}`}
      >
        {segment.text}
      </span>
    ) : (
      segment.text
    )
  );
}

function SheetMention({ memberId }: { readonly memberId: string }) {
  const { members } = useChatDirectory();
  return (
    <span className="font-medium text-ink">
      @{memberName(members, memberId)}
    </span>
  );
}

export function SheetInline({ inline }: { readonly inline: Inline }) {
  switch (inline._tag) {
    case "Text":
      return <SheetText text={inline.text} />;
    case "MemberMention":
      return <SheetMention memberId={inline.memberId} />;
    case "Link":
      return <SheetText text={inline.text ?? withoutProtocol(inline.url)} />;
    default:
      return <RichInline inline={inline} />;
  }
}
