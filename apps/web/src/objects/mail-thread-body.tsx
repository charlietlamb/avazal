import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ThreadMessages } from "@/components/mail/reader/thread/thread-messages";
import { threadQuery } from "@/mail/data/mail-queries";
import { PLACEHOLDER_THREAD } from "@/mail/list/placeholder-rows";
import type { TrackedSend } from "@/mail/sending/send-phase";
import { displaySubject } from "@/mail/threads/thread-row-text";
import { seedDetail } from "@/mail/threads/thread-seed";

const PLACEHOLDER = seedDetail(PLACEHOLDER_THREAD);
const NOT_OUTGOING: ReadonlyMap<string, TrackedSend> = new Map();
const OWNER = { email: null };

export function MailThreadBody({ threadId }: { readonly threadId: string }) {
  const [now] = useState(() => new Date());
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
        <div className="flex flex-col gap-3 pt-4 pb-5">
          <h2 className="px-4 font-semibold text-ink text-title [overflow-wrap:anywhere]">
            {displaySubject(detail.thread.subject)}
          </h2>
          <ThreadMessages
            messages={detail.messages}
            now={now}
            outgoing={NOT_OUTGOING}
            owner={OWNER}
          />
        </div>
      </SkeletonScope>
    </div>
  );
}
