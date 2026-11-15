import type { ThreadAction, ThreadDetail } from "@avazal/schema/mail/ai";
import {
  type DraftEdits,
  NO_DRAFT_EDITS,
  withDraftEdits,
} from "@/components/dev/mail/fixtures/mail-fixture-draft-edits";
import { detailAfter } from "@/mail/inbox/inbox-edits";

export interface FixtureEdits extends DraftEdits {
  readonly archived: ReadonlySet<string>;
  readonly reads: Readonly<Record<string, ThreadAction>>;
}

export const NO_EDITS: FixtureEdits = {
  ...NO_DRAFT_EDITS,
  archived: new Set(),
  reads: {},
};

export const applyEdits = (
  detail: ThreadDetail,
  edits: FixtureEdits
): ThreadDetail => {
  const read = edits.reads[detail.thread.id];
  const edited = withDraftEdits(detail, edits);
  return read === undefined ? edited : detailAfter(edited, read);
};

export const editAct = (
  edits: FixtureEdits,
  threadId: string,
  action: ThreadAction
): FixtureEdits => {
  if (action === "archive") {
    return { ...edits, archived: new Set([...edits.archived, threadId]) };
  }
  if (action === "unarchive") {
    return {
      ...edits,
      archived: new Set(
        [...edits.archived].filter((archived) => archived !== threadId)
      ),
    };
  }
  return { ...edits, reads: { ...edits.reads, [threadId]: action } };
};
