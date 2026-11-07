import type { ExternalId } from "@avazal/schema/chat/ids";
import { Badge } from "@avazal/ui/components/badge/badge";
import { memberName, memberSpeaker } from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { IntroSection } from "@/components/chat/intro-section";
import { SelfIntroActions } from "@/components/chat/self-intro-actions";

export function SelfIntro({ memberId }: { readonly memberId: ExternalId }) {
  const { members } = useChatDirectory();
  return (
    <IntroSection
      actions={<SelfIntroActions />}
      badge={
        <Badge size="sm" variant="chip">
          you
        </Badge>
      }
      className="pt-8 pb-4"
      media={
        <ChatAvatar size="xl" speaker={memberSpeaker(members, memberId)} />
      }
      title={memberName(members, memberId)}
    >
      This is your space. Draft messages, keep a to-do list or park links and
      files. Only you can see it.
    </IntroSection>
  );
}
