import {
  Draft,
  type DraftBefore,
  DraftId,
  type DraftTimes,
  type Gap,
  type ThreadDraft,
} from "@avazal/schema/mail/ai";

const SIGNATURE = "Charlie Lamb\nFounder, Avazal";

interface DraftInput {
  readonly body: string;
  readonly cc?: readonly string[];
  readonly editedBody?: string;
  readonly gaps?: readonly Gap[];
  readonly times?: DraftTimes;
  readonly to: readonly string[];
}

const draftId = (key: string) => DraftId.make(`mdrf_${key}`);

const recipients = ({ to, cc = [] }: DraftInput) => ({ to, cc });

export const readyDraft = (key: string, input: DraftInput): ThreadDraft => ({
  id: draftId(key),
  status: {
    _tag: "Ready",
    draft: Draft.make({ body: input.body, gaps: input.gaps ?? [] }),
  },
  editedBody: input.editedBody ?? null,
  regenerationFailedAt: null,
  heldSend: null,
  signature: SIGNATURE,
  recipients: recipients(input),
  attachments: [],
  acceptance: null,
  times: input.times ?? null,
});

export const staleDraft = (
  key: string,
  input: DraftInput,
  before: DraftBefore
): ThreadDraft => ({
  id: draftId(key),
  status: {
    _tag: "Stale",
    draft: Draft.make({ body: input.body, gaps: input.gaps ?? [] }),
    before,
  },
  editedBody: input.editedBody ?? null,
  regenerationFailedAt: null,
  heldSend: null,
  signature: SIGNATURE,
  recipients: recipients(input),
  attachments: [],
  acceptance: null,
  times: null,
});

export const failedDraft = (key: string, to: string): ThreadDraft => ({
  id: draftId(key),
  status: { _tag: "Failed", reason: "The draft repeated your signature." },
  editedBody: null,
  regenerationFailedAt: null,
  heldSend: null,
  signature: SIGNATURE,
  recipients: { to: [to], cc: [] },
  attachments: [],
  acceptance: null,
  times: null,
});

export const sentDraft = (key: string, to: string): ThreadDraft => ({
  id: draftId(key),
  status: { _tag: "Sent", edited: true },
  editedBody: null,
  regenerationFailedAt: null,
  heldSend: null,
  signature: SIGNATURE,
  recipients: { to: [to], cc: [] },
  attachments: [],
  acceptance: null,
  times: null,
});
