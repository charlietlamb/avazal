import {
  PreviewCard,
  PreviewCardContent,
  PreviewCardTrigger,
} from "@avazal/ui/components/overlays/preview-card";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { FLOATING_SURFACE } from "@avazal/ui/lib/popup";
import { mentionClass } from "@avazal/ui/lib/text/mention";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { profileSearch } from "@/chat/search/chat-search-patches";
import { MentionCard } from "@/components/chat/blocks/mention-card";
import { MemberName } from "@/components/chat/members/member-name";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const MEMBER_PILL_DELAY_MS = 400;

export function MemberInline({
  inline: { memberId },
}: InlineProps<"MemberMention">) {
  const { me } = useChatDirectory();
  return (
    <PreviewCard>
      <PreviewCardTrigger
        delay={MEMBER_PILL_DELAY_MS}
        render={
          <Link
            className={cn(
              mentionClass(memberId === me ? "attention" : "mention"),
              `cursor-pointer outline-none ${FOCUS_RING}`
            )}
            data-member-link={memberId}
            search={profileSearch(memberId)}
            to="."
          />
        }
      >
        @<MemberName memberId={memberId} />
      </PreviewCardTrigger>
      <PreviewCardContent className={cn(FLOATING_SURFACE, "w-75 rounded-lg")}>
        <MentionCard memberId={memberId} />
      </PreviewCardContent>
    </PreviewCard>
  );
}
