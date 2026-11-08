import type { ThreadDetail, ThreadDraft } from "@avazal/schema/mail/ai";
import type { Dispatch, SetStateAction } from "react";
import {
  discardedDraft,
  editedDraft,
  generatedDraft,
  keptDraft,
  sentDraft,
  sentReply,
} from "@/components/dev/mail/fixture-draft-changes";
import { FIXTURE_NOW } from "@/components/dev/mail/fixtures/mail-fixture-builders";
import {
  editDraft,
  editReply,
} from "@/components/dev/mail/fixtures/mail-fixture-draft-edits";
import type { FixtureEdits } from "@/components/dev/mail/fixtures/mail-fixture-edits";
import { settle } from "@/components/dev/settle";
import type { DraftRequest } from "@/mail/drafts/draft-view";
import { useDraftRequests } from "@/mail/drafts/use-draft-requests";
import type { DraftActions } from "@/mail/state/mail-state";

const WRITE_DELAY_MS = 1500;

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
    return settle(undefined, 300);
  };

  const { request, requests } = useDraftRequests({
    clock: () => FIXTURE_NOW,
    initial: initialRequests,
    post: async (threadId) => {
      await settle(undefined, WRITE_DELAY_MS);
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
      await settle(undefined, 600);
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
