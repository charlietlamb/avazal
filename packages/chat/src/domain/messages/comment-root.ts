import type { SystemEvent } from "@avazal/schema/chat/messages/message";

const COMMENT_ROOTS: ReadonlySet<string> = new Set([
  "list_record_comment",
  "document_comment_root",
]);

export const isCommentRootSubtype = (subtype: string | undefined) =>
  subtype !== undefined && COMMENT_ROOTS.has(subtype);

export const isCommentRoot = (system: SystemEvent | null) =>
  system?._tag === "unknown" && isCommentRootSubtype(system.subtype);
