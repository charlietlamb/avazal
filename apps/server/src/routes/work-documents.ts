import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { Database } from "@avazal/db/client";
import { Documents } from "@avazal/documents/documents";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { toExternalId, toWorkspaceId } from "@avazal/schema/chat/ids";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import {
  type DocumentId,
  DocumentNotFound,
} from "@avazal/schema/documents/documents";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDocument } from "@avazal/schema/tasks/work-documents";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect, Array as EffectArray } from "effect";
import { answered } from "./chat/chat-errors";
import { workDocumentsStore } from "./work-documents-store";
import { readWorkItemSource } from "./work-item-source";
import { workItemsStore } from "./work-items-store";

export const WorkDocumentsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "workDocuments",
  (handlers) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const work = workItemsStore(db);
      const links = workDocumentsStore(db);
      const documents = yield* Documents;
      const surfaces = yield* ChatSurfaces;

      const readableFile = (member: Member, id: DocumentId) =>
        documents.read(member, id).pipe(
          Effect.flatMap(({ node }) =>
            node.kind === "file"
              ? Effect.succeed(node)
              : Effect.fail(new DocumentNotFound())
          ),
          Effect.catchTags({
            DocumentConflict: () =>
              Effect.fail(new HttpApiError.ServiceUnavailable()),
            DocumentInvalid: () =>
              Effect.fail(new HttpApiError.ServiceUnavailable()),
            DocumentStorageFailed: () =>
              Effect.fail(new HttpApiError.ServiceUnavailable()),
          })
        );

      return handlers
        .handle("list", ({ path, urlParams }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            yield* readWorkItemSource(
              work,
              surfaces,
              member,
              path.id,
              urlParams.conversationId
            ).pipe(answered("WorkDocuments.authorizeList"));
            const rows = yield* links.list(member.organizationId, path.id);
            return yield* Effect.forEach(
              rows,
              ({
                documentId,
              }): Effect.Effect<
                WorkDocument,
                HttpApiError.ServiceUnavailable
              > =>
                readableFile(member, documentId).pipe(
                  Effect.map((node) => ({ _tag: "Readable" as const, node })),
                  Effect.catchTag("DocumentNotFound", () =>
                    Effect.succeed({ _tag: "Restricted" as const, documentId })
                  )
                ),
              { concurrency: 4 }
            );
          }).pipe(Effect.withSpan("WorkDocuments.list"))
        )
        .handle("link", ({ path, payload }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            yield* readWorkItemSource(
              work,
              surfaces,
              member,
              path.id,
              payload.conversationId
            ).pipe(answered("WorkDocuments.authorizeLink"));
            const node = yield* readableFile(member, payload.documentId);
            yield* links.link(
              member.organizationId,
              path.id,
              payload.documentId,
              payload.conversationId
            );
            return { _tag: "Readable" as const, node };
          }).pipe(Effect.withSpan("WorkDocuments.link"))
        )
        .handle("unlink", ({ path, urlParams }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            yield* readWorkItemSource(
              work,
              surfaces,
              member,
              path.id,
              urlParams.conversationId
            ).pipe(answered("WorkDocuments.authorizeUnlink"));
            yield* readableFile(member, path.documentId);
            yield* links.unlink(
              member.organizationId,
              path.id,
              path.documentId
            );
          }).pipe(Effect.withSpan("WorkDocuments.unlink"))
        )
        .handle("backlinks", ({ path }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            yield* readableFile(member, path.documentId);
            const rows = yield* links.backlinks(
              member.organizationId,
              path.documentId
            );
            const visible = yield* Effect.forEach(
              rows,
              ({ workItemId, workspaceId, conversationId }) =>
                Effect.gen(function* () {
                  const id = WorkItemId.make(workItemId);
                  const { source, row, task } = yield* readWorkItemSource(
                    work,
                    surfaces,
                    member,
                    id,
                    conversationId
                  );
                  const titleField = source.fields.find(
                    (field) => field.role === "title"
                  );
                  const value = titleField && task.values[titleField.id];
                  return {
                    id,
                    workspaceId: toWorkspaceId(workspaceId),
                    conversationId,
                    listId: toExternalId(row.sourceListId),
                    rowId: task.id,
                    title: value?._tag === "Text" ? plainText(value.rich) : "",
                  };
                }).pipe(Effect.option),
              { concurrency: 4 }
            );
            return EffectArray.getSomes(visible);
          }).pipe(Effect.withSpan("WorkDocuments.backlinks"))
        );
    })
);
