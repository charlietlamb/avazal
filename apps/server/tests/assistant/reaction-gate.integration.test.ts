import { expect } from "bun:test";
import type { Reacted } from "@avazal/chat/ports/ingest-announcements";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "@avazal/chat/repositories/accounts/chat-accounts";
import {
  ChatPreferencesStore,
  ChatPreferencesStoreLive,
} from "@avazal/chat/repositories/chat-preferences";
import { SealedTablesLive } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { chatAccount } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { DEFAULT_REACTION_TRIGGERS } from "@avazal/schema/assistant/reactions";
import { ExternalId, toConversationId } from "@avazal/schema/chat/ids";
import { EmojiName } from "@avazal/schema/slack/ids";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import {
  Duration,
  Effect,
  Layer,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import {
  ReactionGate,
  ReactionGateLive,
} from "../../src/assistant/reaction-gate";

const x = (value: string) => ExternalId.make(value);

const GateTestLive = Layer.mergeAll(
  ChatAccountsLive,
  ChatPreferencesStoreLive
).pipe(
  Layer.provideMerge(SealedTablesLive),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const team = (slug: string) =>
  Effect.gen(function* () {
    const owner = yield* seedOrganization(slug);
    const accounts = yield* ChatAccounts;
    const workspaceId = yield* accounts.upsertWorkspace({
      organizationId: owner.organizationId,
      provider: "sandbox",
      externalId: x(`T0${slug}`),
      name: slug,
      domain: null,
      iconUrl: null,
      ownAppId: null,
      plan: null,
      status: "live",
    });
    yield* accounts.upsertAccount({
      workspaceId,
      organizationId: owner.organizationId,
      userId: owner.userId,
      authAccountId: null,
      memberExternalId: x("U0OWNER"),
      scope: null,
    });
    const reaction = (memberId: string, emoji: string): Reacted => ({
      _tag: "Reacted",
      organizationId: owner.organizationId,
      workspaceId,
      conversationId: toConversationId(`chcv_${slug}`),
      messageId: x("1.000100"),
      memberExternalId: x(memberId),
      emoji,
      added: true,
    });
    return { owner, reaction };
  });

const gated = <A, E, R>(body: Effect.Effect<A, E, R | ReactionGate>) =>
  body.pipe(
    Effect.provide(ReactionGateLive),
    Effect.provide(TestContext.TestContext)
  );

const emojisOf = (reactions: readonly Reacted[]) =>
  Effect.map(
    Effect.flatMap(ReactionGate, (gate) => gate.jobsOf(reactions)),
    (jobs) => jobs.map(({ emoji }): string => emoji)
  );

it.live(GateTestLive, 60_000)("ReactionGate", (it) => {
  it.effect("a member's verb reaction enqueues a job as that member", () =>
    Effect.gen(function* () {
      const { owner, reaction } = yield* team("gate-member");

      const jobs = yield* gated(
        Effect.flatMap(ReactionGate, (gate) =>
          gate.jobsOf([reaction("U0OWNER", "eyes")])
        )
      );

      expect(jobs).toMatchObject([
        {
          _tag: "RunReaction",
          userId: owner.userId,
          organizationId: owner.organizationId,
          emoji: "eyes",
          added: true,
        },
      ]);
    })
  );

  it.effect(
    "RX-02: a partner or non-member reaction is ignored before enqueue",
    () =>
      Effect.gen(function* () {
        const { reaction } = yield* team("gate-partner");

        expect(
          yield* gated(
            emojisOf([
              reaction("U0PARTNER", "eyes"),
              reaction("U0GUEST", "bell"),
            ])
          )
        ).toEqual([]);
      })
  );

  it.effect(
    "RX-19: a reaction from an account that needs reconnecting is ignored",
    () =>
      Effect.gen(function* () {
        const { owner, reaction } = yield* team("gate-reauth");
        yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db
              .update(chatAccount)
              .set({ status: "reauth" })
              .where(eq(chatAccount.organizationId, owner.organizationId))
          )
        );

        expect(yield* gated(emojisOf([reaction("U0OWNER", "eyes")]))).toEqual(
          []
        );
      })
  );

  it.effect(
    "RX-03: Avazal's own signal reaction is never read back as a verb",
    () =>
      Effect.gen(function* () {
        const { reaction } = yield* team("gate-signal");

        expect(
          yield* gated(
            emojisOf([
              reaction("U0OWNER", "raised_hand"),
              reaction("U0OWNER", "hammer_and_wrench"),
              reaction("U0AVAZALBOT", "eyes"),
            ])
          )
        ).toEqual([]);
      })
  );

  it.effect(
    "RX-16: a changed claim emoji keeps the old one working for up to 60 seconds",
    () =>
      Effect.gen(function* () {
        const { owner, reaction } = yield* team("gate-ttl");
        const preferences = yield* ChatPreferencesStore;
        const pointUp = Schema.decodeSync(EmojiName)("point_up");

        const seen = yield* gated(
          Effect.gen(function* () {
            const before = yield* emojisOf([reaction("U0OWNER", "eyes")]);
            yield* preferences.set(owner, {
              reactionTriggers: {
                ...DEFAULT_REACTION_TRIGGERS,
                claim: pointUp,
              },
            });
            yield* TestClock.adjust(Duration.seconds(59));
            const cached = yield* emojisOf([
              reaction("U0OWNER", "eyes"),
              reaction("U0OWNER", "point_up"),
            ]);
            yield* TestClock.adjust(Duration.seconds(2));
            const fresh = yield* emojisOf([
              reaction("U0OWNER", "eyes"),
              reaction("U0OWNER", "point_up"),
            ]);
            return { before, cached, fresh };
          })
        );

        expect(seen).toEqual({
          before: ["eyes"],
          cached: ["eyes"],
          fresh: ["point_up"],
        });
      })
  );
});
