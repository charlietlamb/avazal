import { expect, test } from "bun:test";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import type { SealedTables } from "@avazal/crypto/sealed-tables";
import type { Database } from "@avazal/db/client";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { Effect, Layer } from "effect";
import { Documents } from "../src/documents";
import { DocumentsLive } from "../src/documents-live";
import { makeDocumentObjectKind } from "../src/repositories/document-object-kind";
import {
  DocumentSourceAccessDenied,
  TestDocumentContentStore,
} from "./testing";

const run = <A, E>(
  program: Effect.Effect<A, E, Documents | Database | SealedTables>
) =>
  Effect.runPromise(
    program.pipe(
      Effect.provide(
        DocumentsLive.pipe(
          Layer.provide(TestDocumentContentStore),
          Layer.provide(DocumentSourceAccessDenied)
        )
      ),
      Effect.provide(CryptoMemoryKmsLive.pipe(Layer.provideMerge(TestDatabase)))
    )
  );

test(
  "document refs search and resolve native files for their organization only",
  () =>
    run(
      Effect.gen(function* () {
        const member = yield* seedOrganization("refs");
        const stranger = yield* seedOrganization("elsewhere");
        const docs = yield* Documents;
        const kind = yield* makeDocumentObjectKind;
        const file = yield* docs.create(member, {
          parentId: null,
          name: "Roadmap",
          kind: "file",
          markdown: "# Plan",
        });
        yield* docs.create(member, {
          parentId: null,
          name: "Roadmaps",
          kind: "folder",
        });
        expect(yield* kind.search(member, "road", 10)).toEqual([file.id]);
        expect(yield* kind.search(stranger, "road", 10)).toEqual([]);
        const ref = {
          _tag: "Avazal",
          id: file.id,
          message: null,
          thread: null,
        } as const;
        const resolved = yield* kind.resolve(member, [ref]);
        expect([...resolved.values()]).toEqual([
          {
            _tag: "Document",
            id: file.id,
            url: objectUrl(file.id),
            title: "Roadmap",
            source: "avazal",
          },
        ]);
        expect((yield* kind.resolve(stranger, [ref])).size).toBe(0);
      })
    ),
  30_000
);
