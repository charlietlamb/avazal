import { expect } from "bun:test";
import { ChatTokens } from "@avazal/chat-sync/services/connections/chat-tokens";
import { Database } from "@avazal/db/client";
import { documentAccessConfirmation } from "@avazal/db/schema";
import { DocumentsLive } from "@avazal/documents/documents-live";
import { TestDocumentContentStore } from "@avazal/documents/testing/testing";
import { AuthRevoked, Transient } from "@avazal/schema/providers/errors";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { ConfigProvider, Effect, Layer } from "effect";
import { DocumentSourcesLive } from "../../src/adapters/document-sources";
import { ApiHarness, apiClient } from "../api-client";
import { documentFixture } from "./document-feature-harness";

const DocumentsWithSources = DocumentsLive.pipe(
  Layer.provide(
    DocumentSourcesLive.pipe(
      Layer.provide(
        Layer.setConfigProvider(ConfigProvider.fromMap(new Map()))
      )
    )
  ),
  Layer.provide(TestDocumentContentStore)
);

it.live(ApiHarness, 120_000)("document listing credentials", (it) => {
  for (const rejected of ["revoked", "busy"] as const) {
    it.effect(
      `checks ${rejected} credentials before listing a fresh confirmed document`,
      () =>
        Effect.gen(function* () {
          const f = yield* documentFixture(`list-credentials-${rejected}`);
          const db = yield* Database;
          const tokens = yield* ChatTokens;
          let failure: AuthRevoked | Transient | undefined;
          let credentialChecks = 0;
          yield* Effect.gen(function* () {
            const call = yield* apiClient(f.session);
            const confirmations = () =>
              Effect.promise(() =>
                db
                  .select()
                  .from(documentAccessConfirmation)
                  .where(
                    eq(documentAccessConfirmation.remoteObjectId, f.fileId)
                  )
              );
            const listed = yield* call("/v1/documents");
            expect(listed.status).toBe(200);
            expect(listed.body.nodes.map(({ id }: { id: string }) => id)).toEqual([
              f.document.node.id,
            ]);
            const saved = yield* confirmations();
            expect(saved).toHaveLength(1);
            expect(credentialChecks).toBe(1);
            const requests = (yield* f.fake.requests()).length;
            const cached = yield* call("/v1/documents");
            expect(cached.body.nodes).toEqual(listed.body.nodes);
            expect((yield* f.fake.requests()).length).toBe(requests);
            expect(credentialChecks).toBe(2);
            failure =
              rejected === "revoked"
                ? new AuthRevoked()
                : new Transient({ reason: "Credential provider is busy" });
            const hidden = yield* call("/v1/documents");
            expect(hidden.status).toBe(200);
            expect(hidden.body.nodes).toEqual([]);
            expect(credentialChecks).toBe(3);
            expect((yield* f.fake.requests()).length).toBe(requests);
            expect(yield* confirmations()).toEqual(
              rejected === "revoked" ? [] : saved
            );
          }).pipe(
            Effect.provide(DocumentsWithSources),
            Effect.provideService(ChatTokens, {
              accessToken: (accountId) =>
                Effect.suspend(() => {
                  credentialChecks += 1;
                  return failure === undefined
                    ? tokens.accessToken(accountId)
                    : Effect.fail(failure);
                }),
            })
          );
        }).pipe(Effect.scoped)
    );
  }
});
