import { expect } from "bun:test";
import { ChatTokens } from "@avazal/chat-sync/services/connections/chat-tokens";
import { Database } from "@avazal/db/client";
import { documentAccessConfirmation } from "@avazal/db/schema";
import { DocumentsLive } from "@avazal/documents/documents-live";
import { TestDocumentContentStore } from "@avazal/documents/testing/testing";
import { AuthRevoked, Transient } from "@avazal/schema/providers/errors";
import { SlackApiError, SlackWire } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { eq } from "drizzle-orm";
import { Clock, ConfigProvider, Deferred, Effect, Layer } from "effect";
import { DocumentSourcesLive } from "../../src/adapters/document-sources";
import { ApiHarness, apiClient } from "../api-client";
import { documentFixture } from "./document-feature-harness";

const DocumentsWithSources = DocumentsLive.pipe(
  Layer.provide(
    DocumentSourcesLive.pipe(
      Layer.provide(Layer.setConfigProvider(ConfigProvider.fromMap(new Map())))
    )
  ),
  Layer.provide(TestDocumentContentStore)
);

it.live(ApiHarness, 120_000)("document listing credentials", (it) => {
  for (const rejected of ["denied", "busy"] as const) {
    it.effect(
      `returns a stale listing before a ${rejected} source recheck settles`,
      () =>
        Effect.gen(function* () {
          const f = yield* documentFixture(`list-source-${rejected}`);
          const db = yield* Database;
          const wire = yield* SlackWire;
          const started = yield* Deferred.make<void>();
          const release = yield* Deferred.make<void>();
          let rejectedChecks = 0;
          yield* Effect.gen(function* () {
            const call = yield* apiClient(f.session);
            const listed = yield* call("/v1/documents");
            expect(
              listed.body.nodes.map(({ id }: { id: string }) => id)
            ).toEqual([f.document.node.id]);
            expect(rejectedChecks).toBe(0);
            const now = yield* Clock.currentTimeMillis;
            const at = new Date(now - 6 * 60_000);
            yield* Effect.promise(() =>
              db
                .update(documentAccessConfirmation)
                .set({ confirmedAt: at })
                .where(eq(documentAccessConfirmation.remoteObjectId, f.fileId))
            );
            const rechecked = yield* call("/v1/documents");
            expect(rechecked.status).toBe(200);
            expect(rechecked.body.nodes).toEqual(listed.body.nodes);
            yield* started;
            expect(rejectedChecks).toBe(1);
            expect(yield* Deferred.isDone(release)).toBe(false);
            const confirmations = Effect.promise(() =>
              db
                .select({ confirmedAt: documentAccessConfirmation.confirmedAt })
                .from(documentAccessConfirmation)
                .where(eq(documentAccessConfirmation.remoteObjectId, f.fileId))
            );
            expect(yield* confirmations).toEqual([{ confirmedAt: at }]);
            yield* Deferred.succeed(release, undefined);
            const saved =
              rejected === "denied"
                ? yield* eventually(confirmations, (rows) => rows.length === 0)
                : yield* confirmations;
            expect(saved).toEqual(
              rejected === "denied" ? [] : [{ confirmedAt: at }]
            );
            const settled = yield* call("/v1/documents");
            expect(settled.status).toBe(200);
            expect(settled.body.nodes).toEqual(
              rejected === "denied" ? [] : listed.body.nodes
            );
          }).pipe(
            Effect.provide(DocumentsWithSources),
            Effect.provideService(SlackWire, {
              call: (method, params, schema, caller, multipart) =>
                method === "files.info" && params.file === f.fileId
                  ? Effect.gen(function* () {
                      rejectedChecks += 1;
                      yield* Deferred.succeed(started, undefined);
                      yield* release;
                      return yield* Effect.fail(
                        rejected === "denied"
                          ? new SlackApiError({
                              method,
                              error: "access_denied",
                            })
                          : new Transient({ reason: "Slack is busy" })
                      );
                    })
                  : wire.call(method, params, schema, caller, multipart),
            })
          );
        }).pipe(Effect.scoped)
    );
  }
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
            expect(
              listed.body.nodes.map(({ id }: { id: string }) => id)
            ).toEqual([f.document.node.id]);
            const saved = yield* confirmations();
            expect(saved).toHaveLength(1);
            const requests = (yield* f.fake.requests()).length;
            const cached = yield* call("/v1/documents");
            expect(cached.body.nodes).toEqual(listed.body.nodes);
            expect((yield* f.fake.requests()).length).toBe(requests);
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
