import { expect } from "bun:test";
import {
  Tracking,
  type TrackingLink,
} from "@avazal/ambient/services/assistant/tracking";
import { TrackingVerbs } from "@avazal/ambient/services/assistant/tracking-live";
import { Membership } from "@avazal/auth/membership/membership";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatPreferencesStoreLive } from "@avazal/chat/repositories/chat-preferences";
import { ChatStore, ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { SealedTablesLive } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { chatConversation } from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { ChatMessageRef } from "@avazal/schema/ambient/effects";
import { DEFAULT_REACTION_TRIGGERS } from "@avazal/schema/assistant/reactions";
import { ExternalId, toConversationId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { EmojiName } from "@avazal/schema/slack/ids";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Array as Arr, DateTime, Effect, Exit, Layer } from "effect";
import { claimAsk, linkAsk } from "../../src/assistant/claim-ask";
import {
  ReactionRuns,
  ReactionRunsLive,
} from "../../src/assistant/run-reaction";
import { WorkspaceFeatures } from "../../src/workspace-features/workspace-features";

const x = (value: string) => ExternalId.make(value);
const CHANNEL = x("C0CLAIM");
const MESSAGE = x("1.000100");

const claims: [Member, MessageRef, boolean][] = [];
const links: [MessageRef, TrackingLink][] = [];
const ISSUE: TrackingLink = { linearIssueId: "ENG-7" };

const RecordingTracking = Layer.succeed(
  Tracking,
  Tracking.of({
    claim: (actor, ref, { signal }) =>
      Effect.sync(() => {
        claims.push([actor, ref, signal]);
        return { ref, stage: "claimed", owner: actor.memberId, working: false };
      }),
    link: (_actor, ref, link) =>
      Effect.sync(() => {
        links.push([ref, link]);
        return { ref, stage: "open", working: false };
      }),
    list: () => Effect.succeed([]),
    shipped: () => Effect.die("unused"),
    startRun: () => Effect.die("unused"),
    told: () => Effect.die("unused"),
  })
);

const members: Member[] = [];
const assistantOff = new Set<string>();
const refusals: [Member, MessageRef, string][] = [];

const ReactionRunsTestLive = ReactionRunsLive.pipe(
  Layer.provide(
    Layer.mergeAll(
      Layer.mock(Membership, {
        lookup: (userId, organizationId) =>
          Effect.succeed(
            Arr.findFirst(
              members,
              (member) =>
                member.userId === userId &&
                member.organizationId === organizationId
            )
          ),
      }),
      Layer.mock(WorkspaceFeatures, {
        enabled: (organizationId, feature) =>
          Effect.succeed(
            !(feature === "assistant" && assistantOff.has(organizationId))
          ),
      }),
      Layer.mock(TrackingVerbs, {
        refused: (actor, ref, reason) =>
          Effect.sync(() => {
            refusals.push([actor, ref, reason]);
          }),
      }),
      ChatPreferencesStoreLive
    )
  )
);

const ClaimTestLive = Layer.mergeAll(
  ChatAccountsLive,
  ChatStoreLive,
  ReactionRunsTestLive
).pipe(
  Layer.provideMerge(RecordingTracking),
  Layer.provideMerge(SealedTablesLive),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const team = (slug: string) =>
  Effect.gen(function* () {
    const owner = yield* seedOrganization(slug);
    const bystander = yield* seedMember(owner.organizationId, `${slug}-by`);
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
    yield* Effect.forEach(
      [
        [owner, "U0OWNER"],
        [bystander, "U0BY"],
      ] as const,
      ([member, memberId]) =>
        accounts.upsertAccount({
          workspaceId,
          organizationId: owner.organizationId,
          userId: member.userId,
          authAccountId: null,
          memberExternalId: x(memberId),
          scope: null,
        })
    );
    yield* (yield* ChatStore).apply(workspaceId, [
      {
        _tag: "ConversationUpserted",
        conversation: {
          externalId: CHANNEL,
          kind: "channel",
          name: "claims",
          topic: null,
          purpose: null,
          dmMemberId: null,
          shared: "none",
          archived: false,
          readOnly: false,
          postingRestricted: false,
          threadsRestricted: false,
          tabs: [],
          huddle: null,
        },
      },
      {
        _tag: "MembershipSet",
        conversationId: CHANNEL,
        memberId: x("U0OWNER"),
        state: "joined",
        at: new Date(0),
      },
    ]);
    const [row] = yield* Effect.flatMap(Database, (db) =>
      Effect.promise(() =>
        db
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(eq(chatConversation.workspaceId, workspaceId))
      )
    );
    return {
      owner,
      bystander,
      ask: { conversationId: toConversationId(row?.id), messageId: MESSAGE },
    };
  });

const askRef = (ask: ChatMessageRef): MessageRef => ({
  source: "chat",
  conversationId: ask.conversationId,
  id: ask.messageId,
});

const claimReaction = (actor: Member, ask: ChatMessageRef) =>
  Effect.flatMap(ReactionRuns, (reactions) =>
    reactions.run({
      _tag: "RunReaction",
      userId: actor.userId,
      organizationId: actor.organizationId,
      ref: askRef(ask),
      emoji: EmojiName.make(DEFAULT_REACTION_TRIGGERS.claim),
      added: true,
      at: DateTime.unsafeNow(),
    })
  );

const refused = <R>(
  effect: Effect.Effect<unknown, { readonly _tag: string }, R>
) => Effect.map(Effect.flip(effect), (error) => error._tag);

it.live(ClaimTestLive, 60_000)("claimAsk", (it) => {
  it.effect("claims for a member of the ask's conversation", () =>
    Effect.gen(function* () {
      const { owner, ask } = yield* team("claim-member");
      claims.length = 0;

      const view = yield* claimAsk(owner, ask, { signal: true });

      expect(view.stage).toBe("claimed");
      expect(claims).toEqual([
        [
          owner,
          { source: "chat", conversationId: ask.conversationId, id: MESSAGE },
          true,
        ],
      ]);
    })
  );

  it.effect("refuses a teammate who isn't in the conversation", () =>
    Effect.gen(function* () {
      const { bystander, ask } = yield* team("claim-bystander");
      claims.length = 0;

      expect(yield* refused(claimAsk(bystander, ask, { signal: true }))).toBe(
        "TrackingNotFound"
      );
      expect(claims).toEqual([]);
    })
  );

  it.effect("refuses a member of another organization", () =>
    Effect.gen(function* () {
      const { ask } = yield* team("claim-home");
      const { owner: stranger } = yield* team("claim-away");
      claims.length = 0;

      expect(yield* refused(claimAsk(stranger, ask, { signal: false }))).toBe(
        "TrackingNotFound"
      );
      expect(claims).toEqual([]);
    })
  );

  it.effect("links for a member of the ask's conversation", () =>
    Effect.gen(function* () {
      const { owner, ask } = yield* team("link-member");
      links.length = 0;

      yield* linkAsk(owner, ask, ISSUE);

      expect(links).toEqual([
        [
          { source: "chat", conversationId: ask.conversationId, id: MESSAGE },
          ISSUE,
        ],
      ]);
    })
  );

  it.effect(
    "refuses a link from a teammate outside the conversation or another organization",
    () =>
      Effect.gen(function* () {
        const { bystander, ask } = yield* team("link-home");
        const { owner: stranger } = yield* team("link-away");
        links.length = 0;

        expect(yield* refused(linkAsk(bystander, ask, ISSUE))).toBe(
          "TrackingNotFound"
        );
        expect(yield* refused(linkAsk(stranger, ask, ISSUE))).toBe(
          "TrackingNotFound"
        );
        expect(links).toEqual([]);
      })
  );

  it.effect(
    "a claim reaction claims with assistant on and does nothing with it off",
    () =>
      Effect.gen(function* () {
        const { owner, ask } = yield* team("react-gate");
        members.push(owner);
        claims.length = 0;

        assistantOff.add(owner.organizationId);
        yield* claimReaction(owner, ask);
        expect(claims).toEqual([]);

        assistantOff.delete(owner.organizationId);
        yield* claimReaction(owner, ask);
        expect(claims.map(([actor]) => actor)).toEqual([owner]);
      })
  );

  it.effect("a refused claim reaction tells the reactor why", () =>
    Effect.gen(function* () {
      const { bystander, ask } = yield* team("react-refused");
      members.push(bystander);
      claims.length = 0;
      refusals.length = 0;

      yield* claimReaction(bystander, ask);

      expect(claims).toEqual([]);
      expect(refusals).toEqual([
        [bystander, askRef(ask), "Nothing is tracked on that message yet."],
      ]);
    })
  );

  it.effect("a reaction by someone who left the workspace is skipped", () =>
    Effect.gen(function* () {
      const { owner, ask } = yield* team("react-left");
      claims.length = 0;
      refusals.length = 0;

      const exit = yield* Effect.exit(claimReaction(owner, ask));

      expect(Exit.isSuccess(exit)).toBe(true);
      expect([claims, refusals]).toEqual([[], []]);
    })
  );
});
