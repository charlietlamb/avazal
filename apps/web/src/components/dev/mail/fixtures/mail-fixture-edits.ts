import type {
  SenderOverride,
  SmartLabelId,
  ThreadAction,
  ThreadDetail,
} from "@avazal/schema/mail/ai";
import {
  type DraftEdits,
  NO_DRAFT_EDITS,
  withDraftEdits,
} from "@/components/dev/mail/fixtures/mail-fixture-draft-edits";
import { detailAfter } from "@/mail/inbox/inbox-edits";
import {
  type LabelChoice,
  withLabel,
  withThreadLabel,
} from "@/mail/threads/thread-labels";

interface LabelToggle {
  readonly choice: LabelChoice;
  readonly labelId: SmartLabelId;
}

type LabelToggles = readonly LabelToggle[];

export interface FixtureEdits extends DraftEdits {
  readonly archived: ReadonlySet<string>;
  readonly labels: Readonly<Record<string, LabelToggles>>;
  readonly overrides: Readonly<Record<string, SenderOverride | null>>;
  readonly reads: Readonly<Record<string, ThreadAction>>;
}

export const NO_EDITS: FixtureEdits = {
  ...NO_DRAFT_EDITS,
  archived: new Set(),
  labels: {},
  overrides: {},
  reads: {},
};

const withOverride = (
  detail: ThreadDetail,
  override: SenderOverride | null | undefined
): ThreadDetail => {
  if (override === undefined) {
    return detail;
  }
  const tab = override?._tag === "Move" ? override.tab : detail.thread.tab;
  return {
    ...detail,
    thread: { ...detail.thread, tab },
    sender: { ...detail.sender, override },
  };
};

const withAvazalDecision = (
  current: ThreadDetail,
  base: ThreadDetail,
  labelId: SmartLabelId
): ThreadDetail => {
  const cleared = withThreadLabel(current, labelId, null);
  return {
    ...cleared,
    thread: {
      ...cleared.thread,
      labels: withLabel(
        cleared.thread.labels,
        labelId,
        base.thread.labels.includes(labelId)
      ),
    },
  };
};

const withToggles = (
  detail: ThreadDetail,
  toggles: LabelToggles | undefined
): ThreadDetail =>
  (toggles ?? []).reduce(
    (current, { labelId, choice }) =>
      choice === null
        ? withAvazalDecision(current, detail, labelId)
        : withThreadLabel(current, labelId, choice),
    detail
  );

export const applyEdits = (
  detail: ThreadDetail,
  edits: FixtureEdits
): ThreadDetail => {
  const email = detail.sender.email;
  const read = edits.reads[detail.thread.id];
  const edited = withDraftEdits(
    withToggles(
      withOverride(detail, edits.overrides[email]),
      edits.labels[email]
    ),
    edits
  );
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

export const editOverride = (
  edits: FixtureEdits,
  email: string,
  override: SenderOverride | null
): FixtureEdits => ({
  ...edits,
  overrides: { ...edits.overrides, [email]: override },
});

export const editLabel = (
  edits: FixtureEdits,
  email: string,
  labelId: SmartLabelId,
  choice: LabelChoice
): FixtureEdits => ({
  ...edits,
  labels: {
    ...edits.labels,
    [email]: [...(edits.labels[email] ?? []), { labelId, choice }],
  },
});
