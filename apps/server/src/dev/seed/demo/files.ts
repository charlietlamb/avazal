import { Database } from "@avazal/db/client";
import { member } from "@avazal/db/schema";
import { Documents } from "@avazal/documents/documents";
import { DocumentsLive } from "@avazal/documents/documents-live";
import { DocumentContentStoreLive } from "@avazal/documents/repositories/content-store";
import { DocumentSourceAccess } from "@avazal/documents/sources/source-access";
import {
  DocumentNotFound,
  type DocumentId,
}  from "@avazal/schema/documents/documents";
import type { Member } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import type { DemoContext } from "./context";
import { type DemoFile, FOLDERS } from "./files-content";

const NativeOnly = Layer.succeed(DocumentSourceAccess, {
  check: () => Effect.fail(new DocumentNotFound()),
});

export const FilesSeedLive = DocumentsLive.pipe(
  Layer.provideMerge(DocumentContentStoreLive),
  Layer.provideMerge(NativeOnly)
);

const memberOf = (context: DemoContext) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: member.id, role: member.role })
        .from(member)
        .where(
          and(
            eq(member.organizationId, context.owner.organizationId),
            eq(member.userId, context.owner.userId)
          )
        )
    );
    if (row === undefined) {
      return yield* Effect.dieMessage("demo owner has no member row");
    }
    return {
      _tag: "Member",
      userId: context.owner.userId,
      organizationId: context.owner.organizationId,
      memberId: row.id,
      role: row.role,
    } as Member;
  });

const seedFile = (actor: Member, parentId: DocumentId, file: DemoFile) =>
  Effect.gen(function* () {
    const documents = yield* Documents;
    const node = yield* documents.create(actor, {
      parentId,
      name: file.name,
      kind: "file",
      markdown: file.markdown,
    });
    if (file.revised !== undefined && node.revisionId !== null) {
      yield* documents.save(actor, {
        id: node.id,
        expectedRevisionId: node.revisionId,
        markdown: file.revised,
      });
    }
  });

export const seedFiles = (context: DemoContext) =>
  Effect.gen(function* () {
    const documents = yield* Documents;
    const actor = yield* memberOf(context);
    yield* Effect.forEach(
      FOLDERS,
      (folder) =>
        Effect.gen(function* () {
          const root = yield* documents.create(actor, {
            parentId: null,
            name: folder.name,
            kind: "folder",
          });
          yield* Effect.forEach(folder.files, (file) =>
            seedFile(actor, root.id, file)
          );
        }),
      { concurrency: 1 }
    );
  }).pipe(Effect.withSpan("DemoSeed.files"));
