import { Documents } from "@avazal/documents/documents";
import { DocumentsLive } from "@avazal/documents/documents-live";
import { DocumentContentStoreLive } from "@avazal/documents/repositories/content-store";
import { DocumentSourceAccess } from "@avazal/documents/sources/source-access";
import { seededBy } from "@avazal/fixtures/demo-links";
import {
  type DocumentId,
  DocumentNotFound,
} from "@avazal/schema/documents/documents";
import type { Member } from "@avazal/schema/principal";
import { Effect, identity, Layer } from "effect";
import { type DemoContext, ownerMember } from "./context";
import { type DemoFile, FOLDERS } from "./files-content";

const NativeOnly = Layer.succeed(DocumentSourceAccess, {
  check: () => Effect.fail(new DocumentNotFound()),
});

export const NativeDocumentsLive = DocumentsLive.pipe(
  Layer.provideMerge(NativeOnly)
);

export const FilesSeedLive = NativeDocumentsLive.pipe(
  Layer.provideMerge(DocumentContentStoreLive)
);

const seedFile = (actor: Member, parentId: DocumentId, file: DemoFile) =>
  Effect.gen(function* () {
    const documents = yield* Documents;
    const node = yield* documents
      .create(actor, {
        parentId,
        name: file.name,
        kind: "file",
        markdown: file.markdown,
      })
      .pipe(file.key === undefined ? identity : seededBy(file.key));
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
    const actor = yield* ownerMember(context);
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
