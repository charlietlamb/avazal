import type { DraftStatus, DraftStatusTag } from "@avazal/schema/mail/ai";

export interface ExistingDraft {
  readonly editedBody: string | null;
  readonly generatedAt: Date;
  readonly messageId: string;
  readonly statusTag: DraftStatusTag;
}

export interface GeneratedDraft {
  readonly messageId: string;
  readonly requestedAt: Date | undefined;
}

const holdsEdits = (existing: ExistingDraft) =>
  existing.editedBody !== null &&
  (existing.statusTag === "Ready" || existing.statusTag === "Stale");

export const acceptsGenerated = (
  existing: ExistingDraft | undefined,
  incoming: GeneratedDraft
) => {
  if (existing === undefined) {
    return true;
  }
  const sameMessage = existing.messageId === incoming.messageId;
  if (incoming.requestedAt !== undefined) {
    return !(sameMessage && existing.generatedAt >= incoming.requestedAt);
  }
  return !(sameMessage || holdsEdits(existing));
};

export type OpenStatus = Extract<
  DraftStatus,
  { readonly _tag: "Ready" | "Stale" }
>;

export const isOpen = (status: DraftStatus): status is OpenStatus =>
  status._tag === "Ready" || status._tag === "Stale";
