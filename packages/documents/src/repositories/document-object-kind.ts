import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { documentBinding, fileNode } from "@avazal/db/schema";
import { DocumentId } from "@avazal/schema/documents/documents";
import type { Member } from "@avazal/schema/principal";
import { objectKind, summariesByRef } from "@avazal/schema/refs/object-kinds";
import { FileProvider } from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { slackFileUrl } from "@avazal/schema/refs/parsers/slack";
import { matchesTitle, typeAheadQuery } from "@avazal/schema/refs/title-match";
import { and, desc, eq, inArray, isNull, or, type SQL, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { sourceVisibility } from "../sources/source-visibility";
import { sourceSeenBy } from "./document-visibility";
import { FileNodes } from "./sealed-registry";

const isFileProvider = Schema.is(FileProvider);

export const makeDocumentObjectKind = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  const visibility = yield* sourceVisibility;

  const canSee = (viewer: Member): SQL =>
    or(isNull(documentBinding.documentId), sourceSeenBy(db, viewer)) ??
    sql`false`;

  const visible = (viewer: Member, match: SQL) =>
    Effect.promise(() =>
      db
        .select({
          id: fileNode.id,
          organizationId: fileNode.organizationId,
          name: fileNode.name,
          binding: documentBinding,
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

  const liveOnly = (viewer: Member, rows: readonly Visible[]) =>
    Effect.filter(
      rows,
      ({ binding }) =>
        binding === null
          ? Effect.succeed(true)
          : visibility.live(viewer, binding),
      { concurrency: 8 }
    );

  const summaryOf = (row: Visible): ObjectSummary => {
    const { id, binding } = row;
    const source = isFileProvider(binding?.provider)
      ? binding.provider
      : "avazal";
    return {
      _tag: "Document",
      id,
      url:
        source === "slack" && binding !== null
          ? slackFileUrl(binding.remoteWorkspaceId, binding.remoteObjectId)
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
        Effect.flatMap((rows) => {
          const wanted = typeAheadQuery(text);
          return liveOnly(
            viewer,
            rows.filter(({ name }) => matchesTitle(wanted, name))
          );
        }),
        Effect.map((rows) => rows.slice(0, limit).map(({ id }) => id)),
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
        Effect.flatMap((rows) => liveOnly(viewer, rows)),
        Effect.map((documents) =>
          summariesByRef(refs, (ref) => {
            const row = documents.find((candidate) =>
              ref._tag === "Avazal"
                ? candidate.id === ref.id
                : candidate.binding?.provider === ref.provider &&
                  candidate.binding.remoteObjectId === ref.fileId
            );
            return row && summaryOf(row);
          })
        ),
        Effect.withSpan("DocumentObjectKind.resolve")
      ),
  });
});
