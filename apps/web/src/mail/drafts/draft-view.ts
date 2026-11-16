import type {
  Draft,
  DraftBefore,
  ThreadDetail,
  ThreadDraft,
} from "@avazal/schema/mail/ai";
import { firstName, senderName } from "@/mail/compose/recipients/addresses";
import { emptyGapIds, parseDraftBody } from "@/mail/drafts/draft-body";
import { listTime } from "@/mail/mail-time";

export const DRAFT_SLOW_MS = 60_000;

export type DraftRequest =
  | {
      readonly status: "writing";
      readonly baseline: string;
      readonly startedAt: Date;
    }
  | { readonly status: "failed"; readonly baseline: string };

export type DraftView =
  | { readonly kind: "none" }
  | { readonly kind: "write"; readonly followUp: boolean }
  | { readonly kind: "writing" }
  | { readonly kind: "slow" }
  | { readonly kind: "failed" }
  | {
      readonly kind: "compose";
      readonly draft: ThreadDraft;
      readonly content: Draft;
      readonly before: DraftBefore | null;
    };

export const draftSignature = (draft: ThreadDraft | null) => {
  if (draft === null) {
    return "none";
  }
  const { status } = draft;
  const body =
    status._tag === "Ready" || status._tag === "Stale" ? status.draft.body : "";
  const failedAt = draft.regenerationFailedAt?.getTime() ?? "";
  return `${draft.id}|${status._tag}|${body}|${failedAt}`;
};

const requestView = (request: DraftRequest, now: Date): DraftView => {
  if (request.status === "failed") {
    return { kind: "failed" };
  }
  return now.getTime() - request.startedAt.getTime() < DRAFT_SLOW_MS
    ? { kind: "writing" }
    : { kind: "slow" };
};

const ownerSentLast = (detail: ThreadDetail) =>
  detail.messages.at(-1)?.fromOwner === true;

const idleView = (detail: ThreadDetail, offerWrite: boolean): DraftView => {
  if (ownerSentLast(detail)) {
    return { kind: "write", followUp: true };
  }
  return offerWrite ? { kind: "write", followUp: false } : { kind: "none" };
};

export const draftView = (
  detail: ThreadDetail,
  request: DraftRequest | undefined,
  now: Date
): DraftView => {
  const { draft } = detail;
  if (request && request.baseline === draftSignature(draft)) {
    return requestView(request, now);
  }
  const offerWrite = detail.thread.tab === "needs_reply";
  if (draft === null) {
    return idleView(detail, offerWrite);
  }
  if (draft.sending !== undefined) {
    return { kind: "none" };
  }
  const { status } = draft;
  switch (status._tag) {
    case "Ready":
      return { kind: "compose", draft, content: status.draft, before: null };
    case "Stale":
      return {
        kind: "compose",
        draft,
        content: status.draft,
        before: status.before,
      };
    case "Failed":
      return { kind: "failed" };
    case "Discarded":
      return idleView(detail, offerWrite);
    default:
      return idleView(detail, false);
  }
};

export const staleNote = (before: DraftBefore, now: Date) =>
  `Written before ${firstName(senderName(before.from, before.from))}'s ${listTime(before.at, now)} reply.`;

export const draftEditorKey = (draft: ThreadDraft, content: Draft) =>
  `${draft.id}|${content.body}`;

const REQUESTABLE = new Set<DraftView["kind"]>(["write", "slow", "failed"]);

const canRequestDraft = (view: DraftView) => REQUESTABLE.has(view.kind);

export const canAskForReply = (detail: ThreadDetail, view: DraftView) =>
  canRequestDraft(view) ||
  (view.kind === "none" &&
    detail.messages.at(-1)?.fromOwner === false &&
    detail.draft?.sending === undefined);

export type DraftState = "none" | "gaps" | "ready";

export const draftState = (view: DraftView): DraftState => {
  if (view.kind !== "compose" || view.before !== null) {
    return "none";
  }
  const body = view.draft.editedBody ?? view.content.body;
  return emptyGapIds(parseDraftBody(body, view.content.gaps)).length > 0
    ? "gaps"
    : "ready";
};

export const liveDraftState = (
  presence: { readonly emptyGaps: number } | null,
  fallback: DraftState
): DraftState => {
  if (presence === null) {
    return fallback;
  }
  return presence.emptyGaps > 0 ? "gaps" : "ready";
};
