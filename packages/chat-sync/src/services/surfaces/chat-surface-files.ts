import { FileUnreachable } from "@avazal/chat/domain/errors";
import { ChatSurfaceReads } from "@avazal/chat/repositories/surfaces/surfaces";
import { Duration, Effect, Either } from "effect";
import { WriteContext } from "../writes/write-context";
import type { ChatSurfacesShape } from "./chat-surfaces";

const FILE_RETRY_AFTER = Duration.seconds(1);

export const surfaceFiles = Effect.gen(function* () {
  const context = yield* WriteContext;
  const reads = yield* ChatSurfaceReads;

  const fileBody: ChatSurfacesShape["fileBody"] = (
    session,
    workspaceId,
    fileId,
    variant,
    options
  ) =>
    Effect.gen(function* () {
      const writer = yield* context.inWorkspace(session, workspaceId);
      const outcome = yield* writer.run((chat) =>
        Effect.either(chat.fileStream(fileId, variant, options))
      );
      if (Either.isRight(outcome)) {
        return outcome.right;
      }
      const error = outcome.left;
      if (
        error._tag === "Transient" ||
        error._tag === "ConversationRefused" ||
        error._tag === "RateLimited"
      ) {
        return yield* new FileUnreachable({
          retryAfter:
            error._tag === "RateLimited" ? error.retryAfter : FILE_RETRY_AFTER,
        });
      }
      return yield* writer.guard(Effect.fail(error));
    }).pipe(
      Effect.withSpan("ChatSurfaces.fileBody", {
        attributes: { fileId, variant },
      })
    );

  const files: ChatSurfacesShape["files"] = (session, workspaceId, query) =>
    Effect.flatMap(context.inWorkspace(session, workspaceId), (writer) =>
      reads.files(writer.viewer, query)
    ).pipe(Effect.withSpan("ChatSurfaces.files"));

  const conversationFiles: ChatSurfacesShape["conversationFiles"] = (
    session,
    conversationId,
    query
  ) =>
    Effect.flatMap(context.inConversation(session, conversationId), (writer) =>
      reads.files(writer.viewer, { ...query, conversationId })
    ).pipe(Effect.withSpan("ChatSurfaces.conversationFiles"));

  const canvases: ChatSurfacesShape["canvases"] = (session, workspaceId) =>
    Effect.flatMap(context.inWorkspace(session, workspaceId), (writer) =>
      writer.capabilities.canvases || writer.capabilities.lists
        ? reads.canvases(writer.viewer)
        : Effect.succeed({ canvases: [] })
    ).pipe(Effect.withSpan("ChatSurfaces.canvases"));

  return { canvases, conversationFiles, fileBody, files };
});
