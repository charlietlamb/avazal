import type { FileUnreachable } from "@avazal/chat/domain/errors";
import type { FileVariant } from "@avazal/chat/ports/chat-provider-types";
import type { ChatReads } from "@avazal/chat/repositories/chat-reads";
import type { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import type { WriteError } from "@avazal/chat-sync/services/writes/write-context";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { CurrentMember } from "@avazal/schema/principal";
import {
  HttpApiError,
  HttpServerRequest,
  type HttpServerResponse,
} from "@effect/platform";
import { Clock, Effect, Option } from "effect";
import { chatRejected } from "../chat-errors";
import {
  fileOptions,
  fileResponse,
  fileTag,
  notModified,
  serverTiming,
  tryAgainLater,
} from "./file-response";

export interface FileRequest {
  readonly path: {
    readonly fileId: ExternalId;
    readonly workspaceId: ChatWorkspaceId;
  };
  readonly urlParams: {
    readonly download?: "1" | undefined;
    readonly variant: FileVariant;
  };
}

const SLOW_FILE_MS = 1000;

const since = (started: number) =>
  Effect.map(Clock.currentTimeMillis, (now) => now - started);

const served = (
  response: HttpServerResponse.HttpServerResponse,
  total: number
) =>
  (total > SLOW_FILE_MS ? Effect.logInfo : Effect.logDebug)(
    "chat file served"
  ).pipe(Effect.as(response));

const failed = (
  error: FileUnreachable | WriteError,
  unknownFile: boolean,
  timing: string
) =>
  Effect.gen(function* () {
    yield* Effect.logWarning("chat file failed").pipe(
      Effect.annotateLogs({ error: error._tag })
    );
    if (error._tag === "FileUnreachable") {
      return tryAgainLater(error.retryAfter, timing);
    }
    return yield* error._tag === "Rejected" && unknownFile
      ? Effect.fail(new HttpApiError.NotFound())
      : Effect.fail(error);
  });

export const serveChatFile =
  (reads: typeof ChatReads.Service, surfaces: typeof ChatSurfaces.Service) =>
  ({ path, urlParams }: FileRequest) =>
    Effect.gen(function* () {
      const started = yield* Clock.currentTimeMillis;
      const member = yield* CurrentMember;
      const request = yield* HttpServerRequest.HttpServerRequest;
      const stored = Option.getOrNull(
        yield* reads.file(member, path.workspaceId, path.fileId)
      );
      const access = yield* since(started);
      const tag = fileTag(path.fileId, urlParams.variant);
      if (stored !== null && request.headers["if-none-match"] === tag) {
        yield* Effect.logDebug("chat file not modified");
        return notModified(tag, serverTiming({ access }));
      }
      const meta = stored?.file ?? null;
      const body = yield* surfaces
        .fileBody(member, path.workspaceId, path.fileId, urlParams.variant, {
          ...fileOptions(urlParams.variant, request.headers.range, stored),
          ...(meta?.mimeType ? { mimeType: meta.mimeType } : {}),
        })
        .pipe(Effect.either);
      const total = yield* since(started);
      const timing = serverTiming({ access, slack: total - access });
      const logged = Effect.annotateLogs({ timing, stored: stored !== null });
      return yield* body._tag === "Right"
        ? served(
            fileResponse({
              body: body.right,
              download: urlParams.download === "1",
              fileId: path.fileId,
              meta,
              timing,
              variant: urlParams.variant,
            }),
            total
          ).pipe(logged)
        : failed(body.left, meta === null, timing).pipe(logged);
    }).pipe(
      Effect.catchTags({
        WriteNotFound: () => Effect.fail(new HttpApiError.NotFound()),
        Rejected: (error) => Effect.fail(chatRejected(error)),
      }),
      Effect.withSpan("ChatReadApi.file", {
        attributes: { fileId: path.fileId, variant: urlParams.variant },
      }),
      Effect.annotateLogs({
        workspaceId: path.workspaceId,
        fileId: path.fileId,
        variant: urlParams.variant,
      })
    );
