import type { ThreadDetail, ThreadDraft } from "@avazal/schema/mail-ai";
import type { Dispatch, SetStateAction } from "react";
import {
  discardedDraft,
  editedDraft,
  generatedDraft,
  keptDraft,
  sentDraft,
  sentReply,
} from "@/components/dev/fixture-draft-changes";
import { FIXTURE_NOW } from "@/components/dev/mail-fixture-builders";
import {
  editDraft,
  editReply,
} from "@/components/dev/mail-fixture-draft-edits";
import type { FixtureEdits } from "@/components/dev/mail-fixture-edits";
import type { DraftRequest } from "@/mail/draft-view";
import type { DraftActions } from "@/mail/mail-state";
import { useDraftRequests } from "@/mail/use-draft-requests";

const WRITE_DELAY_MS = 1500;

const settle = (delay = 300) =>
  new Promise<void>((resolve) => setTimeout(resolve, delay));

export function useFixtureDraftActions({
  details,
  initialRequests,
  setEdits,
}: {
  readonly details: readonly ThreadDetail[];
  readonly initialRequests: Readonly<Record<string, DraftRequest>>;
  readonly setEdits: Dispatch<SetStateAction<FixtureEdits>>;
}): DraftActions {
  const change = (
    draftId: string,
    next: (draft: ThreadDraft) => ThreadDraft
  ) => {
    const detail = details.find((candidate) => candidate.draft?.id === draftId);
    if (detail?.draft) {
      const draft = next(detail.draft);
      setEdits((edits) => editDraft(edits, detail.thread.id, draft));
    }
    return settle();
  };

  const { request, requests } = useDraftRequests({
    clock: () => FIXTURE_NOW,
    initial: initialRequests,
    post: async (threadId) => {
      await settle(WRITE_DELAY_MS);
      const detail = details.find(
        (candidate) => candidate.thread.id === threadId
      );
      if (detail) {
        setEdits((edits) => editDraft(edits, threadId, generatedDraft(detail)));
      }
    },
  });

  return {
    discard: (draftId) => change(draftId, discardedDraft),
    keep: (draftId) => change(draftId, keptDraft),
    request,
    requests,
    save: (draftId, edit) =>
      change(draftId, (draft) => editedDraft(draft, edit)),
    send: async (threadId, reply) => {
      await settle(600);
      const detail = details.find(
        (candidate) => candidate.thread.id === threadId
      );
      if (!detail?.draft) {
        return;
      }
      const draft = detail.draft;
      setEdits((edits) =>
        editReply(
          editDraft(edits, threadId, sentDraft(draft)),
          threadId,
          sentReply(detail, reply, draft.signature)
        )
      );
    },
  };
}
