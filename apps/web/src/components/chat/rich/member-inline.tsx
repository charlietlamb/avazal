import {
  PreviewCard,
  PreviewCardContent,
  PreviewCardTrigger,
} from "@avazal/ui/components/preview-card";
import { pillClass } from "@avazal/ui/lib/pill";
import { FLOATING_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { memberName } from "@/chat/chat-directory";
import { profileSearch } from "@/chat/chat-view";
import { useChatDirectory } from "@/components/chat/chat-context";
import { MemberName } from "@/components/chat/member-link";
import { MentionCard } from "@/components/chat/mention-card";
import type { InlineProps } from "@/components/chat/rich/inline-props";
import { MemberAvatar } from "@/components/chat/rich/member-avatar";

const MEMBER_PILL_DELAY_MS = 400;

export function MemberInline({
  inline: { memberId },
}: InlineProps<"MemberMention">) {
  const { me, members } = useChatDirectory();
  return (
    <PreviewCard>
      <PreviewCardTrigger
        delay={MEMBER_PILL_DELAY_MS}
        render={
          <Link
            aria-label={`@${memberName(members, memberId)}`}
            className={pillClass(
              {
                tone: memberId === me ? "attention" : "plain",
                variant: "inline",
              },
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
