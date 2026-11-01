import { ownedBy } from "@avazal/chat/viewer";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatMembership,
  documentBinding,
  fileNode,
} from "@avazal/db/schema";
import { objectKind } from "@avazal/refs/object-kinds";
import type { DocumentId } from "@avazal/schema/documents";
import type { Member } from "@avazal/schema/principal";
import {
  FileProvider,
  type RefKey,
  refKey,
} from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { slackFileUrl } from "@avazal/schema/refs/parsers/slack";
import {
  and,
  eq,
  exists,
  inArray,
  isNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { Effect, Schema } from "effect";
import { FileNodes } from "./sealed-registry";

const isFileProvider = Schema.is(FileProvider);

export const makeDocumentObjectKind = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;

  const canSee = (viewer: Member): SQL =>
    or(
      isNull(documentBinding.documentId),
      exists(
        db
          .select({ id: chatAccount.id })
          .from(chatAccount)
          .leftJoin(
            chatMembership,
            and(
              eq(chatMembership.accountId, chatAccount.id),
              eq(chatMembership.conversationId, documentBinding.conversationId),
              isNull(chatMembership.leftAt)
            )
          )
          .where(
            and(
              ownedBy(viewer),
              eq(chatAccount.workspaceId, documentBinding.workspaceId),
              or(
                isNull(documentBinding.conversationId),
                sql`${chatMembership.conversationId} is not null`
              )
            )
          )
      )
    ) ?? sql`false`;

  const kind = objectKind({
    prefix: "doc",
    tags: ["RemoteFile"],
    resolve: (viewer, refs) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db
            .select({
              id: fileNode.id,
              organizationId: fileNode.organizationId,
              name: fileNode.name,
              provider: documentBinding.provider,
              remoteWorkspaceId: documentBinding.remoteWorkspaceId,
              remoteObjectId: documentBinding.remoteObjectId,
            })
            .from(fileNode)
            .leftJoin(
              documentBinding,
              and(
                eq(documentBinding.documentId, fileNode.id),
                eq(documentBinding.organizationId, fileNode.organizationId)
              )
            )
            .where(
              and(
                eq(fileNode.organizationId, viewer.organizationId),
                eq(fileNode.kind, "file"),
                isNull(fileNode.archivedAt),
                or(
                  inArray(
                    fileNode.id,
                    refs.flatMap((ref) =>
                      ref._tag === "Avazal" ? [ref.id] : []
                    )
                  ),
                  inArray(
                    documentBinding.remoteObjectId,
                    refs.flatMap((ref) =>
                      ref._tag === "RemoteFile" ? [ref.fileId] : []
                    )
                  )
                ),
                canSee(viewer)
              )
            )
        );
        const documents = yield* sealed.open(FileNodes, rows);
        const summaryOf = (row: (typeof documents)[number]): ObjectSummary => {
          const id = row.id as DocumentId;
          const source = isFileProvider(row.provider) ? row.provider : "avazal";
          return {
            _tag: "Document",
            id,
            url:
              source === "slack" &&
              row.remoteWorkspaceId !== null &&
              row.remoteObjectId !== null
                ? slackFileUrl(row.remoteWorkspaceId, row.remoteObjectId)
                : objectUrl(id),
            title: row.name,
            source,
          };
        };
        return new Map<RefKey, ObjectSummary>(
          refs.flatMap((ref) => {
            const row = documents.find((candidate) =>
              ref._tag === "Avazal"
                ? candidate.id === ref.id
                : candidate.provider === ref.provider &&
                  candidate.remoteObjectId === ref.fileId
            );
            return row === undefined ? [] : [[refKey(ref), summaryOf(row)]];
          })
        );
      }).pipe(Effect.withSpan("DocumentObjectKind.resolve")),
  });
  return kind;
});
