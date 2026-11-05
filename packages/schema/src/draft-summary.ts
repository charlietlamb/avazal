import {
  type DraftStatus,
  draftPreview,
  gapTokenIds,
  type ThreadDraftSummary,
} from "./mail-ai";

const unfilledGaps = (body: string) => new Set(gapTokenIds(body)).size;

const currentBody = (status: DraftStatus, editedBody: string | null) =>
  status._tag === "Ready" || status._tag === "Stale"
    ? (editedBody ?? status.draft.body)
    : null;

export const draftSummary = (
  id: ThreadDraftSummary["id"],
  status: DraftStatus,
  editedBody: string | null
): ThreadDraftSummary | undefined => {
  if (
    status._tag === "Sent" ||
    status._tag === "Discarded" ||
    status._tag === "Superseded"
  ) {
    return;
  }
  const body = currentBody(status, editedBody);
  return {
    id,
    status: status._tag,
    gaps: body === null ? 0 : unfilledGaps(body),
    preview: body === null ? "" : draftPreview(body),
  };
};
