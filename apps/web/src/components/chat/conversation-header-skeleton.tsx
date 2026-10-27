import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { ConversationBar } from "@/components/chat/conversation-bar";
import { CONVERSATION_BAR_BUTTON } from "@/components/chat/conversation-bar/conversation-bar-button";
import { HeaderBell } from "@/components/chat/header-bell";

export function ConversationHeaderSkeleton() {
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <SkeletonScope>
        <ConversationBar source={{ name: null, to: "workspace" }}>
          <span className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="skeleton-block size-4 shrink-0 rounded-sm" />
            <span className="skeleton-block h-3 w-24 shrink-0 rounded-sm" />
            <span className="skeleton-block ml-1.5 h-3 w-70 min-w-0 rounded-sm" />
          </span>
          <span className="skeleton-block h-7 w-18.5 shrink-0 rounded-control" />
          <HeaderBell className={CONVERSATION_BAR_BUTTON} muted={false} />
          <ConversationBar.More />
        </ConversationBar>
        <div className="h-9 shrink-0 border-border border-b" />
      </SkeletonScope>
    </div>
  );
}
