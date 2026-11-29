import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { ReactionSignalsTable } from "@/components/settings/slack/reaction-signals-table";
import { ReactionVerbsCard } from "@/components/settings/slack/reaction-verbs-card";
import { SlackEmojiScope } from "@/components/settings/slack/slack-emoji-scope";

export function SlackReactions() {
  const { loaded } = useChatPreferences();
  return (
    <SkeletonScope loading={!loaded}>
      <SlackEmojiScope>
        <ReactionSignalsTable />
        <ReactionVerbsCard />
      </SlackEmojiScope>
    </SkeletonScope>
  );
}
