import { ChatMessageImport } from "@avazal/chat-sync/chat-message-import";
import { ChatMessageImportPlan } from "@avazal/chat-sync/chat-message-import-plan";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { MessageImportBatch } from "@avazal/schema/chat-message-import";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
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
    ),
    { workspaceId: path.workspaceId }
  );

export const chatMessageImportPlan = ({
  path,
}: {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
}) =>
  Effect.flatMap(
    Effect.zip(ChatMessageImportPlan, CurrentMember),
    ([imports, session]) => imports.plan(session, path.workspaceId)
  ).pipe(
    Effect.catchTag("WriteNotFound", () =>
      Effect.fail(new HttpApiError.NotFound())
    ),
    Effect.withSpan("ChatWriteApi.messageImportPlan"),
    Effect.annotateLogs({ workspaceId: path.workspaceId })
  );
