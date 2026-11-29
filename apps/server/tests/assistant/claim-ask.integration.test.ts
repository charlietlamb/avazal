import { expect } from "bun:test";
import {
  Tracking,
  type TrackingLink,
} from "@avazal/ambient/services/assistant/tracking";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStore, ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { SealedTablesLive } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { ExternalId, toConversationId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { seedMember, seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { claimAsk, linkAsk } from "../../src/assistant/claim-ask";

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
    link: (ref, link) =>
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

const ClaimTestLive = Layer.mergeAll(
  RecordingTracking,
  ChatAccountsLive,
  ChatStoreLive
).pipe(
  Layer.provideMerge(SealedTablesLive),
  Layer.provideMerge(CryptoMemoryKmsLive),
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
});
