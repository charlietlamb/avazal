import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { useState } from "react";
import { type DraftRequest, draftSignature } from "@/mail/drafts/draft-view";

type DraftRequests = Readonly<Record<string, DraftRequest>>;

export function useDraftRequests({
  clock,
  initial = {},
  post,
}: {
  readonly clock: () => Date;
  readonly initial?: DraftRequests;
  readonly post: (threadId: string) => Promise<void>;
}) {
  const [requests, setRequests] = useState(initial);

  const track = (threadId: string, request: DraftRequest) =>
    setRequests((current) => ({ ...current, [threadId]: request }));

  const request = (detail: ThreadDetail) => {
    const threadId = detail.thread.id;
    const baseline = draftSignature(detail.draft);
    track(threadId, { status: "writing", baseline, startedAt: clock() });
    post(threadId).catch(() => track(threadId, { status: "failed", baseline }));
  };

  return { request, requests };
}
