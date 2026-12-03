import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { HoverPreview } from "@avazal/ui/components/overlays/preview-card";
import { inlineRefClass } from "@avazal/ui/lib/text/inline-ref";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { profileSearch } from "@/chat/search/chat-search-patches";
import { MentionCard } from "@/components/chat/blocks/mention-card";
import { MemberName } from "@/components/chat/members/member-name";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function MemberInline({
  inline: { memberId },
}: InlineProps<"MemberMention">) {
  const { me } = useChatDirectory();
  return (
    <HoverPreview
      card={<MentionCard memberId={memberId} />}
      className="w-75"
      key={memberId}
      trigger={
        <Link
          className={cn(
            inlineRefClass(memberId === me ? "attention" : "mention"),
            "cursor-pointer"
          )}
          data-member-link={memberId}
          search={profileSearch(memberId)}
          to="."
        />
      }
    >
      <InlineRef.Label>
        @<MemberName memberId={memberId} />
      </InlineRef.Label>
    </HoverPreview>
  );
}
