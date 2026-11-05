import { ownedBy } from "@avazal/chat/viewer";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatMembership,
  documentBinding,
  fileNode,
} from "@avazal/db/schema";
import { objectKind, summariesByRef } from "@avazal/refs/object-kinds";
import { DocumentId } from "@avazal/schema/documents";
import type { Member } from "@avazal/schema/principal";
import { FileProvider } from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { slackFileUrl } from "@avazal/schema/refs/parsers/slack";
import { matchesTitle, typeAheadQuery } from "@avazal/schema/refs/title-match";
import {
  and,
  desc,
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

  const visible = (viewer: Member, match: SQL) =>
    Effect.promise(() =>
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
            match,
            canSee(viewer)
          )
        )
        .orderBy(desc(fileNode.updatedAt))
    ).pipe(
      Effect.flatMap((rows) => sealed.open(FileNodes, rows)),
      Effect.flatMap((rows) =>
        Effect.forEach(rows, (row) =>
          Schema.decodeUnknown(DocumentId)(row.id).pipe(
            Effect.orDie,
            Effect.map((id) => ({ ...row, id }))
          )
        )
      )
    );

  type Visible = Effect.Effect.Success<ReturnType<typeof visible>>[number];

  const summaryOf = (row: Visible): ObjectSummary => {
    const { id } = row;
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

  return objectKind({
    prefix: "doc",
    tags: ["RemoteFile"],
    search: (viewer, text, limit) =>
      visible(viewer, sql`true`).pipe(
        Effect.map((rows) => {
          const wanted = typeAheadQuery(text);
          return rows
            .filter(({ name }) => matchesTitle(wanted, name))
            .slice(0, limit)
            .map(({ id }) => id);
        }),
        Effect.withSpan("DocumentObjectKind.search")
      ),
    resolve: (viewer, refs) =>
      visible(
        viewer,
        or(
          inArray(
            fileNode.id,
            refs.flatMap((ref) => (ref._tag === "Avazal" ? [ref.id] : []))
          ),
          inArray(
            documentBinding.remoteObjectId,
            refs.flatMap((ref) =>
              ref._tag === "RemoteFile" ? [ref.fileId] : []
            )
          )
        ) ?? sql`false`
      ).pipe(
        Effect.map((documents) =>
          summariesByRef(refs, (ref) => {
            const row = documents.find((candidate) =>
              ref._tag === "Avazal"
                ? candidate.id === ref.id
                : candidate.provider === ref.provider &&
                  candidate.remoteObjectId === ref.fileId
            );
            return row && summaryOf(row);
          })
        ),
        Effect.withSpan("DocumentObjectKind.resolve")
      ),
  });
});
