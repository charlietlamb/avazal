import type {
  Document,
  DocumentRevisionId,
} from "@avazal/schema/documents/documents";
import { DocumentWriteBlocked } from "@/documents/api/document-write-blocked";
import {
  fetchDocument,
  saveDocumentDraft,
} from "@/documents/api/documents-api";
import { hasStatus } from "@/lib/network/api";

const write = (
  document: Document,
  baseRevisionId: DocumentRevisionId | null,
  markdown: string
) => {
  if (baseRevisionId === null) {
    throw new DocumentWriteBlocked("NoSavedRevision");
  }
  return saveDocumentDraft({
    id: document.node.id,
    baseRevisionId,
    expectedGeneration: document.draft?.generation ?? 0,
    markdown,
  });
};

const baseOf = (document: Document) =>
  document.draft?.baseRevisionId ?? document.node.revisionId;

export async function saveConnectedDraft(base: Document, markdown: string) {
  try {
    return await write(base, baseOf(base), markdown);
  } catch (error) {
    if (!hasStatus(error, 409)) {
      throw error;
    }
    const current = await fetchDocument(base.node.id);
    const sameDraft =
      base.draft !== null &&
      current.draft?.revisionId === base.draft.revisionId;
    if (sameDraft) {
      return write(current, baseOf(current), markdown);
    }
    if (current.draft === null && base.draft !== null) {
      return write(current, base.draft.baseRevisionId, markdown);
    }
    if (current.draft === null && current.markdown === base.markdown) {
      return write(current, current.node.revisionId, markdown);
    }
    throw error;
  }
}
