import { expect } from "bun:test";
import { makeConnectionsMemory } from "@avazal/auth/connections";
import { Membership } from "@avazal/auth/membership";
import { ChatLookupsLive } from "@avazal/chat/chat-lookups";
import { ChatTokensLive } from "@avazal/chat-sync/chat-tokens";
import { CryptoMemoryLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import {
  account,
  chatAccount,
  chatConversation,
  chatMembership,
  chatWorkspace,
} from "@avazal/db/schema";
import { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { DocumentSourceRef } from "@avazal/schema/document-sync";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq } from "drizzle-orm";
import { Effect, Layer, Option, Redacted } from "effect";
import {
  DocumentSourceIdentity,
  DocumentSourceIdentityLive,
} from "../src/adapters/document-source-identity";

const members = new Map<string, Member>();
const connections = makeConnectionsMemory();
const membership = Layer.succeed(Membership, {
  lookup: (userId, org) =>
    Effect.sync(() => Option.fromNullable(members.get(`${org}:${userId}`))),
  resolve: () => Effect.succeed(Option.none()),
});
const Live = DocumentSourceIdentityLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(ChatLookupsLive, ChatTokensLive, membership)
  ),
  Layer.provideMerge(
    Layer.mergeAll(CryptoMemoryLive, connections.layer, TestDatabase)
  )
);
const seed = (slug: string) =>
  Effect.gen(function* () {
    const member = yield* seedOrganization(slug);
    members.set(`${member.organizationId}:${member.userId}`, member);
    const db = yield* Database;
    const now = new Date(0);
    const workspaceId = `chws_${slug}`;
    const conversationId = ConversationId.make(`chcv_${slug}`);
    const chatId = `chac_${slug}`;
    const authId = `auth_${slug}`;
    const remoteWorkspaceId = `T${slug}`;
    const providerAccountId = `${remoteWorkspaceId}:U${slug}`;
    yield* Effect.promise(async () => {
      await db.insert(account).values({
        id: authId,
        accountId: providerAccountId,
        providerId: "slack",
        userId: member.userId,
        scope: "canvases:read,canvases:write",
        createdAt: now,
        updatedAt: now,
      });
      await db.insert(chatWorkspace).values({
        id: workspaceId,
        organizationId: member.organizationId,
        provider: "slack",
        externalId: remoteWorkspaceId,
        name: new Uint8Array(),
        status: "live",
        createdAt: now,
        updatedAt: now,
      });
      await db.insert(chatAccount).values({
        id: chatId,
        organizationId: member.organizationId,
        workspaceId,
        userId: member.userId,
        authAccountId: authId,
        memberExternalId: `U${slug}`,
        scope: "ignored",
        status: "active",
        createdAt: now,
        updatedAt: now,
      });
      await db.insert(chatConversation).values({
        id: conversationId,
        organizationId: member.organizationId,
        workspaceId,
        externalId: `C${slug}`,
        kind: "channel",
        properties: new Uint8Array(),
        syncedAt: now,
      });
      await db.insert(chatMembership).values({
        accountId: chatId,
        conversationId,
        organizationId: member.organizationId,
        workspaceId,
        joinedAt: now,
      });
    });
    connections.control.grant(providerAccountId, `test-token-${slug}`);
    const source: DocumentSourceRef = {
      provider: "slack",
      workspaceId,
      remoteWorkspaceId,
      remoteObjectId: `F${slug}`,
      connectionId: "not-an-authority",
      conversationId,
    };
    return {
      member,
      db,
      source,
      conversationId,
      chatId,
      authId,
      providerAccountId,
    };
  });

it.live(Live)("document source identity", (it) => {
  it.effect(
    "derives a source from the viewer and uses their own token and auth scopes",
    () =>
      Effect.gen(function* () {
        const f = yield* seed("identity");
        const identity = yield* DocumentSourceIdentity;
        const source = yield* identity.connect(
          f.member,
          f.conversationId,
          ExternalId.make("Fidentity")
        );
        expect(source).toEqual({ ...f.source, connectionId: f.chatId });
        const result = yield* identity.resolve(f.member, f.source);
        expect(result.canWrite).toBe(true);
        expect(Redacted.value(result.caller.token)).toBe("test-token-identity");
        yield* Effect.promise(() =>
          f.db
            .update(account)
            .set({ scope: "canvases:read" })
            .where(eq(account.id, f.authId))
        );
        expect((yield* identity.resolve(f.member, f.source)).canWrite).toBe(
          false
        );
      })
  );
  it.effect(
    "refuses foreign orgs, wrong remote workspaces, and revoked memberships",
    () =>
      Effect.gen(function* () {
        const f = yield* seed("owner");
        const outsider = yield* seed("outsider");
        const identity = yield* DocumentSourceIdentity;
        expect(
          (yield* identity.resolve(outsider.member, f.source).pipe(Effect.flip))
            ._tag
        ).toBe("DocumentNotFound");
        expect(
          (yield* identity
            .resolve(f.member, { ...f.source, remoteWorkspaceId: "Twrong" })
            .pipe(Effect.flip))._tag
        ).toBe("DocumentNotFound");
        members.delete(`${f.member.organizationId}:${f.member.userId}`);
        expect(
          (yield* identity.resolve(f.member, f.source).pipe(Effect.flip))._tag
        ).toBe("DocumentNotFound");
      })
  );
  it.effect(
    "refuses revoked accounts and lost provider tokens without leaking token details",
    () =>
      Effect.gen(function* () {
        const f = yield* seed("revoked");
        const identity = yield* DocumentSourceIdentity;
        connections.control.forget(f.providerAccountId);
        expect(
          (yield* identity.resolve(f.member, f.source).pipe(Effect.flip))._tag
        ).toBe("DocumentNotFound");
        connections.control.grant(f.providerAccountId, "unused-test-token");
        yield* Effect.promise(() =>
          f.db
            .update(chatAccount)
            .set({ status: "revoked" })
            .where(eq(chatAccount.id, f.chatId))
        );
        expect(
          (yield* identity.resolve(f.member, f.source).pipe(Effect.flip))._tag
        ).toBe("DocumentNotFound");
      })
  );
});
