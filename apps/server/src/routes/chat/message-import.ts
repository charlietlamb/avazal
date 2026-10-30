import { ChatMessageImport } from "@avazal/chat-sync/chat-message-import";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { MessageImportBatch } from "@avazal/schema/chat-message-import";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";
import { answeredIn } from "./answered";

const answered = answeredIn("ChatWriteApi");

export const chatImportMessages = ({
  path,
  payload,
}: {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
  readonly payload: MessageImportBatch;
}) =>
  answered(
    "importMessages",
    Effect.flatMap(
      Effect.zip(ChatMessageImport, CurrentMember),
      ([messages, session]) =>
        messages.importBatch(session, path.workspaceId, payload)
    )
  ).pipe(Effect.annotateLogs({ workspaceId: path.workspaceId }));
