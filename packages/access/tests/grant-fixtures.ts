import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatWorkspace,
  contact,
} from "@avazal/db/schema";
import { type ConversationId, toConversationId } from "@avazal/schema/chat/ids";
import type { ContactId } from "@avazal/schema/contacts/contacts";
import type { Member } from "@avazal/schema/principal";
import { and, eq, sql } from "drizzle-orm";
import { Effect } from "effect";
import type { ObjectPolicy, Policies } from "../src/policy";

const EPOCH = new Date(0);
const EMPTY = new Uint8Array();

const run = <A>(query: (db: Database["Type"]) => Promise<A>) =>
  Effect.flatMap(Database, (db) => Effect.promise(() => query(db)));

export const seedContact = (owner: Member, slug: string) =>
  run((db) =>
    db.insert(contact).values({
      id: `cnt_${slug}`,
      organizationId: owner.organizationId,
      userId: owner.userId,
      createdAt: EPOCH,
      updatedAt: EPOCH,
    })
  ).pipe(Effect.as(`cnt_${slug}` as ContactId));

export const seedChannel = (
  organizationId: string,
  slug: string,
  joined: readonly Member[]
) =>
  Effect.gen(function* () {
    const workspaceId = `chws_${slug}`;
    const conversationId = toConversationId(`chcv_${slug}`);
    yield* run(async (db) => {
      await db.insert(chatWorkspace).values({
        id: workspaceId,
        organizationId,
        provider: "slack",
        externalId: `T${slug}`,
        name: EMPTY,
        status: "live",
        createdAt: EPOCH,
        updatedAt: EPOCH,
      });
      await db.insert(chatConversation).values({
        id: conversationId,
        organizationId,
        workspaceId,
        externalId: `C${slug}`,
        kind: "channel",
        properties: EMPTY,
        syncedAt: EPOCH,
      });
      for (const one of joined) {
        const accountId = accountOf(one, slug);
        await db.insert(chatAccount).values({
          id: accountId,
          organizationId,
          workspaceId,
          userId: one.userId,
          memberExternalId: `U${one.userId}`,
          status: "active",
          createdAt: EPOCH,
          updatedAt: EPOCH,
        });
        await db.insert(chatMembership).values({
          accountId,
          conversationId,
          organizationId,
        });
      }
    });
    return conversationId;
  });

const accountOf = (one: Member, slug: string) => `chac_${slug}_${one.userId}`;

export const leaveChannel = (
  one: Member,
  slug: string,
  conversationId: ConversationId
) =>
  run((db) =>
    db
      .update(chatMembership)
      .set({ leftAt: EPOCH })
      .where(
        and(
          eq(chatMembership.accountId, accountOf(one, slug)),
          eq(chatMembership.conversationId, conversationId)
        )
      )
  );

export const revokeChatAccount = (one: Member, slug: string) =>
  run((db) =>
    db
      .update(chatAccount)
      .set({ status: "revoked" })
      .where(eq(chatAccount.id, accountOf(one, slug)))
  );

const nothing = {
  live: () => sql`true`,
  native: () => ({}),
  organization: () => sql`null::text`,
};

const contacts: ObjectPolicy<"Contact"> = {
  live: () => sql`true`,
  native: (owner, id) => ({
    manage: sql`exists (select 1 from ${contact} where ${contact.id} = ${id} and ${contact.userId} = ${owner.userId})`,
  }),
  organization: (id) =>
    sql`(select ${contact.organizationId} from ${contact} where ${contact.id} = ${id})`,
};

export const contactPolicies: Policies = {
  Contact: contacts,
  MailThread: nothing,
  CalendarEvent: nothing,
  ChatConversation: nothing,
};
