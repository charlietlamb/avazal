import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { CurrentMember } from "@avazal/schema/principal";
import type {
  PublicFile,
  PublicFileContent,
} from "@avazal/schema/public/files";
import { fileId, messageId } from "@avazal/schema/public/ids";
import { slackFilePageUrl } from "@avazal/schema/refs/parsers/slack";
import { HttpApiError, HttpServerResponse } from "@effect/platform";
import { Effect, Option } from "effect";
import { delegate } from "../delegate";
import type { InternalClient } from "../internal-api";
import { paginateFrom } from "../page";
import { expectTarget, unsupported } from "../target";
import type { FileQuery } from "./source";

interface Shared {
  readonly conversation: string | null;
  readonly message: string | null;
  readonly sharedAt: Date | null;
  readonly sharedBy: string | null;
}

const toFile = (file: ChatFile, shared: Shared): PublicFile => ({
  ...shared,
  id:
    shared.conversation === null
      ? file.id
      : fileId(shared.conversation, file.id),
  url: slackFilePageUrl(file.id),
  source: "slack",
  name: file.title ?? file.name,
  contentType: file.mimeType,
  size: file.size,
});

export const listChatFiles = (query: FileQuery) => {
  const { account, conversation, kind, sort, query: text } = query;
  const urlParams = {
    kind: kind ?? "all",
    sort: sort ?? "recent",
    query: text,
  };
  const call =
    conversation === undefined
      ? account &&
        ((api: InternalClient) =>
          api.chatSurfaces.files({ path: { workspaceId: account }, urlParams }))
      : (api: InternalClient) =>
          api.chatSurfaces.conversationFiles({
            path: { conversationId: conversation },
            urlParams,
          });
  if (call === undefined) {
    return unsupported("Pass account or conversation to list files.");
  }
  return paginateFrom("files.list", query, call, ({ files }) => [
    files.flatMap((entry) =>
      entry.conversationId === null
        ? []
        : [
            toFile(entry.file, {
              conversation: entry.conversationId,
              message:
                entry.messageId === null
                  ? null
                  : messageId(entry.conversationId, entry.messageId),
              sharedBy: entry.sharedBy,
              sharedAt: entry.sharedAt,
            }),
          ]
    ),
    {},
  ]);
};

export const getChatFile = (id: string) =>
  Effect.gen(function* () {
    const target = yield* expectTarget(id, ["ChatFile"], "chcv_…/<file id>");
    const detail = yield* delegate((api) =>
      api.chatRead.conversation({
        path: { conversationId: target.conversationId },
      })
    );
    if (HttpServerResponse.isServerResponse(detail)) {
      return detail;
    }
    const reads = yield* ChatReads;
    const stored = yield* reads.file(
      yield* CurrentMember,
      detail.conversation.workspaceId,
      target.fileId
    );
    if (Option.isNone(stored)) {
      return yield* new HttpApiError.NotFound();
    }
    return toFile(stored.value.file, {
      conversation: target.conversationId,
      message: null,
      sharedBy: null,
      sharedAt: null,
    }) satisfies PublicFileContent;
  });
