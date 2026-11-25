import type { SystemEvent } from "@avazal/schema/chat/messages/message";

const COMMENT_ROOT = "list_record_comment";

export const isCommentRoot = (system: SystemEvent | null) =>
  system?._tag === "unknown" && system.subtype === COMMENT_ROOT;
