import { Membership } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { chatAccount } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import {
  type DocumentError,
  DocumentStorageFailed,
} from "@avazal/schema/documents/documents";
import type {
  DocumentSnapshot,
  DocumentSourceStep,
  DocumentWritePlan,
} from "@avazal/schema/documents/sync";
import type { Member } from "@avazal/schema/principal";
import { Effect, Layer, Option, Ref } from "effect";
import type { Documents } from "../../src/documents";
import { DocumentsLive } from "../../src/documents-live";
import { DocumentContentStore } from "../../src/repositories/content-store";
import { DocumentProviders } from "../../src/sources/document-providers";
import { DocumentSourceAccess } from "../../src/sources/source-access";
import type { DocumentSync } from "../../src/sync/document-sync";
import { DocumentSyncLive } from "../../src/sync/document-sync-live";
import { DocumentWakeLive } from "../../src/sync/document-wake";
import { seedChatWorkspace, TestDocumentContentStore } from "../testing";

type ProviderMode = "normal" | "lost" | "partial" | "delayed-append";
interface Controls {
  readonly accessFailure: Ref.Ref<Option.Option<DocumentError>>;
  readonly afterWrite: Ref.Ref<Effect.Effect<void, DocumentError>>;
  readonly contentFailure: Ref.Ref<boolean>;
  readonly member: Member;
  readonly membershipActive: Ref.Ref<boolean>;
  readonly mode: Ref.Ref<ProviderMode>;
  readonly readOnce: Ref.Ref<
    Option.Option<Effect.Effect<DocumentSnapshot, DocumentError>>
  >;
  readonly remote: Ref.Ref<DocumentSnapshot>;
  readonly writes: Ref.Ref<number>;
}
const applied = (
  current: DocumentSnapshot,
  step: DocumentSourceStep
): DocumentSnapshot => {
  switch (step._tag) {
    case "Rename":
      return { ...current, title: step.title };
    case "Append":
      return { ...current, markdown: current.markdown + step.markdown };
    case "ReplaceDocument":
      return { ...current, markdown: step.markdown };
    default:
      throw new Error(`The sync harness does not model ${step._tag}`);
  }
};

export const source = {
  provider: "test",
  workspaceId: "local",
  remoteWorkspaceId: "remote",
  remoteObjectId: "canvas",
  conversationId: null,
};
export const runSync = <A, E>(
  program: (
    controls: Controls
  ) => Effect.Effect<A, E, Documents | DocumentSync | Database>
) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const member = yield* seedOrganization("sync");
        yield* seedChatWorkspace(member.organizationId, source.workspaceId);
        const db = yield* Database;
        yield* Effect.promise(() =>
          db.insert(chatAccount).values({
            id: "chac_test",
            workspaceId: source.workspaceId,
            organizationId: member.organizationId,
            userId: member.userId,
            memberExternalId: "U1",
            status: "active",
            createdAt: new Date(0),
            updatedAt: new Date(0),
          })
        );
        const remote = yield* Ref.make<DocumentSnapshot>({
          title: "Canvas",
          markdown: "base",
        });
        const writes = yield* Ref.make(0);
        const mode = yield* Ref.make<ProviderMode>("normal");
        const readOnce = yield* Ref.make<
          Option.Option<Effect.Effect<DocumentSnapshot, DocumentError>>
        >(Option.none());
        const afterWrite = yield* Ref.make<Effect.Effect<void, DocumentError>>(
          Effect.void
        );
        const membershipActive = yield* Ref.make(true);
        const contentFailure = yield* Ref.make(false);
        const accessFailure = yield* Ref.make<Option.Option<DocumentError>>(
          Option.none()
        );
        const providers = DocumentProviders.of({
          read: () =>
            Ref.getAndSet(readOnce, Option.none()).pipe(
              Effect.flatMap(
                Option.match({
                  onNone: () => Ref.get(remote),
                  onSome: (effect) => effect,
                })
              )
            ),
          plan: (_member, _source, request) =>
            Effect.gen(function* () {
              const current = yield* Ref.get(remote);
              if (current.markdown === request.local.markdown) {
                return {
                  _tag: "Unchanged",
                  remote: current,
                } satisfies DocumentWritePlan;
              }
              if (current.markdown !== request.base.markdown) {
                return {
                  _tag: "Conflict",
                  remote: current,
                } satisfies DocumentWritePlan;
              }
              const state = yield* Ref.get(mode);
              if (state === "delayed-append") {
                return {
                  _tag: "Ready",
                  remote: current,
                  steps: [
                    {
                      _tag: "Append",
                      markdown: request.local.markdown.slice(
                        current.markdown.length
                      ),
                    },
                  ],
                } satisfies DocumentWritePlan;
              }
              return {
                _tag: "Ready",
                remote: current,
                steps:
                  state === "partial"
                    ? [
                        { _tag: "Append", markdown: " partial" },
                        { _tag: "Append", markdown: " done" },
                      ]
                    : [
                        {
                          _tag: "ReplaceDocument",
                          markdown: request.local.markdown,
                        },
                      ],
              } satisfies DocumentWritePlan;
            }),
          applyStep: (_member, _source, step) =>
            Effect.gen(function* () {
              yield* Ref.update(writes, (n) => n + 1);
              if ((yield* Ref.get(mode)) === "delayed-append") {
                return yield* new DocumentStorageFailed({
                  reason: "Request timed out while still pending remotely",
                });
              }
              yield* Ref.update(remote, (current) => applied(current, step));
              yield* yield* Ref.get(afterWrite);
              if ((yield* Ref.get(mode)) !== "normal") {
                return yield* new DocumentStorageFailed({
                  reason: "Applied; response lost",
                });
              }
            }),
          verify: (_member, _source, expected) =>
            Ref.get(remote).pipe(
              Effect.map((snapshot) => ({
                matches:
                  snapshot.markdown === expected.markdown &&
                  snapshot.title === expected.title,
                snapshot,
              }))
            ),
        });
        const shared = Layer.mergeAll(
          Layer.effect(
            DocumentContentStore,
            Effect.map(DocumentContentStore, (store) => ({
              ...store,
              get: (key: string) =>
                Ref.get(contentFailure).pipe(
                  Effect.flatMap((failed) =>
                    failed && key.endsWith("plan.enc")
                      ? Effect.fail(
                          new DocumentStorageFailed({
                            reason: "Temporary object read failure",
                          })
                        )
                      : store.get(key)
                  )
                ),
            }))
          ).pipe(Layer.provide(TestDocumentContentStore)),
          Layer.succeed(DocumentProviders, providers),
          Layer.succeed(DocumentSourceAccess, {
            check: () =>
              Ref.get(accessFailure).pipe(
                Effect.flatMap(
                  Option.match({
                    onNone: () => Effect.succeed({ canWrite: true, url: null }),
                    onSome: Effect.fail,
                  })
                )
              ),
          }),
          Layer.succeed(Membership, {
            lookup: (userId, orgId) =>
              Ref.get(membershipActive).pipe(
                Effect.map((active) =>
                  active &&
                  userId === member.userId &&
                  orgId === member.organizationId
                    ? Option.some(member)
                    : Option.none()
                )
              ),
            resolve: () => Effect.succeed(Option.some(member)),
          })
        );
        const services = DocumentSyncLive.pipe(
          Layer.provideMerge(DocumentsLive),
          Layer.provideMerge(DocumentWakeLive),
          Layer.provideMerge(shared)
        );
        return yield* program({
          member,
          remote,
          writes,
          mode,
          readOnce,
          afterWrite,
          membershipActive,
          contentFailure,
          accessFailure,
        }).pipe(Effect.provide(services));
      })
    ).pipe(
      Effect.provide(
        WorkspaceCryptoMemoryKmsLive.pipe(Layer.provideMerge(TestDatabase))
      )
    )
  );
