import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { PLACEHOLDER_CONVERSATION } from "@/chat/view/placeholders";
import { ChannelHeader } from "@/components/chat/headers/channel-header";

const NO_MEMBERS = [] as const;

export function ConversationHeaderSkeleton() {
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <SkeletonScope>
        <ChannelHeader
          conversation={PLACEHOLDER_CONVERSATION}
          memberCount={12}
          memberIds={NO_MEMBERS}
        />
        <div className="shrink-0 border-border border-b">
          <div className="h-9" />
        </div>
      </SkeletonScope>
    </div>
  );
}
