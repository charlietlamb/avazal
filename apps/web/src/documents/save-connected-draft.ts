import type { Document } from "@avazal/schema/documents";
import { fetchDocument, saveDocumentDraft } from "@/documents/documents-api";
import { MailRequestError } from "@/mail/mail-api";

const write = (base: Document, markdown: string) => {
  const baseRevisionId = base.draft?.baseRevisionId ?? base.node.revisionId;
  if (baseRevisionId === null) {
    throw new Error("This document has no saved revision.");
  }
  return saveDocumentDraft({
    id: base.node.id,
    baseRevisionId,
    expectedGeneration: base.draft?.generation ?? 0,
    markdown,
  });
};

export async function saveConnectedDraft(base: Document, markdown: string) {
  try {
    return await write(base, markdown);
  } catch (error) {
    if (!(error instanceof MailRequestError && error.status === 409)) {
      throw error;
    }
    const current = await fetchDocument(base.node.id);
    const sameDraft =
      base.draft !== null &&
      current.draft?.revisionId === base.draft.revisionId;
    const published =
      current.draft === null &&
      current.markdown === (base.draft?.markdown ?? base.markdown);
    if (!(sameDraft || published)) {
      throw error;
    }
    return write(current, markdown);
  }
}
