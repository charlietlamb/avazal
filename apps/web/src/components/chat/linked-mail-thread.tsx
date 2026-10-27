import { EmptyState } from "@avazal/ui/components/empty-state";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useQuery } from "@tanstack/react-query";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ThreadMessages } from "@/components/mail/thread-messages";
import { threadQuery } from "@/mail/mail-queries";
import { PLACEHOLDER_THREAD } from "@/mail/placeholder-rows";
import { seedDetail } from "@/mail/thread-seed";

const PLACEHOLDER = seedDetail(PLACEHOLDER_THREAD);
const NOT_SENDING: ReadonlySet<string> = new Set();
const OWNER = { email: null };

export function LinkedMailThread({ threadId }: { readonly threadId: string }) {
  const { now } = useChatDirectory();
  const query = useQuery(threadQuery(threadId));
  if (query.data === undefined && query.isError) {
    return (
      <div className="flex flex-1 justify-center px-5 pt-12">
        <EmptyState variant="pane">
          <EmptyState.Title>This email thread isn't available</EmptyState.Title>
          <EmptyState.Description>
            It may have been deleted, or it belongs to a mailbox you haven't
            connected.
          </EmptyState.Description>
        </EmptyState>
      </div>
    );
  }
  const detail = query.data ?? PLACEHOLDER;
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]">
      <SkeletonScope loading={query.data === undefined}>
        <div className="flex flex-col gap-3 px-5 pt-4 pb-5">
          <h2 className="font-semibold text-ink text-title [overflow-wrap:anywhere]">
            {detail.thread.subject || "(no subject)"}
          </h2>
          <ThreadMessages
            messages={detail.messages}
            now={now}
            owner={OWNER}
            sendingIds={NOT_SENDING}
          />
        </div>
      </SkeletonScope>
    </div>
  );
}
