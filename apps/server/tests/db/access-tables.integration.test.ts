import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  accessEvent,
  accessGrant,
  calendarCalendar,
  calendarEvent,
  chatConversation,
  chatFile,
  chatWorkspace,
  contact,
  fileNode,
  mailThread,
  organization,
  user,
} from "@avazal/db/schema";
import {
  seedMailAccount,
  seedMember,
  seedOrganization,
} from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { GrantId } from "@avazal/schema/access/ids";
import { it } from "@avazal/testing/effect-test";
import { and, eq, isNull, sql } from "drizzle-orm";
import { Effect } from "effect";

const at = new Date(0);
const empty = new Uint8Array();

const run = <A>(query: () => Promise<A>) => Effect.promise(query);

const constraintOf = (error: unknown): string | undefined => {
  if (typeof error !== "object" || error === null) {
    return;
  }
  if ("constraint" in error && typeof error.constraint === "string") {
    return error.constraint;
  }
  if ("column" in error && typeof error.column === "string") {
    return error.column;
  }
  return "cause" in error ? constraintOf(error.cause) : undefined;
};

const refused = <A>(query: () => Promise<A>) =>
  Effect.tryPromise(query).pipe(
    Effect.flip,
    Effect.map((error) => constraintOf(error.error))
  );

const seed = (slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const owner = yield* seedOrganization(slug);
    const teammate = yield* seedMember(owner.organizationId, `${slug}_mate`);
    const organizationId = owner.organizationId;
    const accountId = `macc_${slug}`;
    yield* seedMailAccount({
      id: accountId,
      organizationId,
      userId: owner.userId,
      email: `${slug}@example.com`,
    });
    const ids = {
      thread: `mthr_${slug}`,
      contact: `cnt_${slug}`,
      calendar: `ccal_${slug}`,
      event: `cevt_${slug}`,
      workspace: `chws_${slug}`,
      conversation: `chcv_${slug}`,
      list: `F${slug}`,
      document: `doc_${slug}`,
    };
    yield* run(async () => {
      await db.insert(mailThread).values({
        id: ids.thread,
        organizationId,
        accountId,
        providerThreadId: `p_${slug}`,
        subject: empty,
        snippet: empty,
        lastMessageAt: at,
      });
      await db.insert(contact).values({
        id: ids.contact,
        organizationId,
        userId: owner.userId,
        createdAt: at,
        updatedAt: at,
      });
      await db.insert(calendarCalendar).values({
        id: ids.calendar,
        organizationId,
        accountId,
        googleId: `g_${slug}`,
        summary: empty,
        timeZone: "UTC",
        updatedAt: at,
      });
      await db.insert(calendarEvent).values({
        id: ids.event,
        organizationId,
        accountId,
        calendarId: ids.calendar,
        googleId: `ge_${slug}`,
        timeKind: "Timed",
        startsAt: at,
        endsAt: at,
        kind: "default",
        availability: "busy",
        status: "confirmed",
        title: empty,
        attendees: empty,
      });
      await db.insert(chatWorkspace).values({
        id: ids.workspace,
        organizationId,
        provider: "slack",
        externalId: `T${slug}`,
        name: empty,
        status: "live",
        createdAt: at,
        updatedAt: at,
      });
      await db.insert(chatConversation).values({
        id: ids.conversation,
        organizationId,
        workspaceId: ids.workspace,
        externalId: `C${slug}`,
        kind: "channel",
        properties: empty,
        syncedAt: at,
      });
      await db.insert(chatFile).values({
        workspaceId: ids.workspace,
        externalId: ids.list,
        organizationId,
        name: empty,
        mode: "list",
      });
      await db.insert(fileNode).values({
        id: ids.document,
        organizationId,
        name: empty,
        kind: "folder",
        createdAt: at,
        updatedAt: at,
      });
    });
    let next = 0;
    const grant = (values: Partial<typeof accessGrant.$inferInsert>) => {
      next += 1;
      return db
        .insert(accessGrant)
        .values({
          id: `grt_${slug}_${next}` as GrantId,
          organizationId,
          level: "view",
          grantedBy: owner.userId,
          createdAt: at,
          ...values,
        })
        .returning();
    };
    const liveGrants = (objectId: string) =>
      db
        .select()
        .from(accessGrant)
        .where(
          and(eq(accessGrant.objectId, objectId), isNull(accessGrant.revokedAt))
        );
    return { db, owner, teammate, organizationId, ids, grant, liveGrants };
  });

it.layer(TestDatabase)("access_grants and access_events", (it) => {
  it.effect("a grant names exactly one object and at most one grantee", () =>
    Effect.gen(function* () {
      const f = yield* seed("shape");
      expect(yield* refused(() => f.grant({}))).toBe("object_id");
      expect(
        yield* refused(() =>
          f.grant({ mailThreadId: f.ids.thread, contactId: f.ids.contact })
        )
      ).toBe("access_grants_one_object");
      expect(
        yield* refused(() =>
          f.grant({
            mailThreadId: f.ids.thread,
            granteeUserId: f.teammate.userId,
            granteeConversationId: f.ids.conversation,
          })
        )
      ).toBe("access_grants_one_grantee");
      expect(
        yield* refused(() =>
          f.grant({ mailThreadId: f.ids.thread, level: "owner" })
        )
      ).toBe("access_grants_level_check");
      const kinds = yield* run(async () => [
        ...(await f.grant({
          mailThreadId: f.ids.thread,
          granteeUserId: f.teammate.userId,
        })),
        ...(await f.grant({
          contactId: f.ids.contact,
          granteeConversationId: f.ids.conversation,
        })),
        ...(await f.grant({ calendarEventId: f.ids.event, level: "manage" })),
      ]);
      expect(kinds.map((row) => row.level)).toEqual(["view", "view", "manage"]);
    })
  );

  it.effect("an object or grantee from another org is refused", () =>
    Effect.gen(function* () {
      const f = yield* seed("tenant");
      const other = yield* seed("tenant_other");
      expect(
        yield* refused(() => f.grant({ mailThreadId: other.ids.thread }))
      ).toBe("access_grants_thread_fk");
      expect(
        yield* refused(() => f.grant({ contactId: other.ids.contact }))
      ).toBe("access_grants_contact_fk");
      expect(
        yield* refused(() => f.grant({ calendarEventId: other.ids.event }))
      ).toBe("access_grants_event_fk");
      expect(
        yield* refused(() =>
          f.grant({
            mailThreadId: f.ids.thread,
            granteeConversationId: other.ids.conversation,
          })
        )
      ).toBe("access_grants_conversation_fk");
    })
  );

  it.effect("re-sharing upserts the live grant's level", () =>
    Effect.gen(function* () {
      const f = yield* seed("upsert");
      const share = (level: string) =>
        f.db
          .insert(accessGrant)
          .values({
            id: `grt_upsert_${level}` as GrantId,
            organizationId: f.organizationId,
            mailThreadId: f.ids.thread,
            granteeUserId: f.teammate.userId,
            level,
            createdAt: at,
          })
          .onConflictDoUpdate({
            target: [
              accessGrant.organizationId,
              accessGrant.objectId,
              accessGrant.granteeKey,
            ],
            targetWhere: sql`${accessGrant.revokedAt} is null`,
            set: { level },
          });
      yield* run(() => share("view"));
      yield* run(() => share("reply"));
      const live = yield* run(() => f.liveGrants(f.ids.thread));
      expect(live.map((row) => [row.id, row.level])).toEqual([
        ["grt_upsert_view", "reply"],
      ]);
      expect(
        yield* refused(() =>
          f.grant({
            mailThreadId: f.ids.thread,
            granteeUserId: f.teammate.userId,
          })
        )
      ).toBe("access_grants_live_idx");
      yield* run(() => f.grant({ mailThreadId: f.ids.thread }));
      expect(
        yield* refused(() => f.grant({ mailThreadId: f.ids.thread }))
      ).toBe("access_grants_live_idx");
    })
  );

  it.effect("two orgs sharing one Connect list keep separate live grants", () =>
    Effect.gen(function* () {
      const a = yield* seed("connect_a");
      const b = yield* seed("connect_b");
      const shared = "FCONNECT";
      yield* run(() =>
        a.db.insert(chatFile).values(
          [a, b].map((f) => ({
            workspaceId: f.ids.workspace,
            externalId: shared,
            organizationId: f.organizationId,
            name: empty,
            mode: "list",
          }))
        )
      );
      const share = (f: typeof a, level: string) =>
        f.db
          .insert(accessGrant)
          .values({
            id: `grt_${f.ids.workspace}_${level}` as GrantId,
            organizationId: f.organizationId,
            chatWorkspaceId: f.ids.workspace,
            chatFileId: shared,
            level,
            createdAt: at,
          })
          .onConflictDoUpdate({
            target: [
              accessGrant.organizationId,
              accessGrant.objectId,
              accessGrant.granteeKey,
            ],
            targetWhere: sql`${accessGrant.revokedAt} is null`,
            set: { level },
          })
          .returning();
      const [first] = yield* run(() => share(a, "view"));
      const [second] = yield* run(() => share(b, "view"));
      const [upserted] = yield* run(() => share(b, "reply"));
      expect(second?.id).not.toBe(first?.id);
      expect(upserted?.id).toBe(second?.id);
      expect(upserted?.organizationId).toBe(b.organizationId);
      const levels = yield* run(() =>
        a.db
          .select({ org: accessGrant.organizationId, level: accessGrant.level })
          .from(accessGrant)
          .where(eq(accessGrant.chatFileId, shared))
      );
      expect(
        Object.fromEntries(levels.map((row) => [row.org, row.level]))
      ).toEqual({ [a.organizationId]: "view", [b.organizationId]: "reply" });
    })
  );

  it.effect("revoking keeps the row and frees the slot for a new grant", () =>
    Effect.gen(function* () {
      const f = yield* seed("revoke");
      const [first] = yield* run(() =>
        f.grant({ contactId: f.ids.contact, granteeUserId: f.teammate.userId })
      );
      yield* run(() =>
        f.db
          .update(accessGrant)
          .set({ revokedAt: at })
          .where(eq(accessGrant.id, first?.id ?? ""))
      );
      expect(yield* run(() => f.liveGrants(f.ids.contact))).toEqual([]);
      yield* run(() =>
        f.grant({ contactId: f.ids.contact, granteeUserId: f.teammate.userId })
      );
      const rows = yield* run(() =>
        f.db
          .select()
          .from(accessGrant)
          .where(eq(accessGrant.contactId, f.ids.contact))
      );
      expect(rows.map((row) => row.revokedAt === null).sort()).toEqual([
        false,
        true,
      ]);
    })
  );

  it.effect("deleting an object, grantee or org cascades its grants", () =>
    Effect.gen(function* () {
      const f = yield* seed("cascade");
      const remaining = () =>
        run(() =>
          f.db
            .select({ id: accessGrant.id, grantedBy: accessGrant.grantedBy })
            .from(accessGrant)
            .where(eq(accessGrant.organizationId, f.organizationId))
        );
      yield* run(async () => {
        await f.grant({ mailThreadId: f.ids.thread });
        await f.grant({ calendarEventId: f.ids.event });
        await f.grant({
          contactId: f.ids.contact,
          granteeConversationId: f.ids.conversation,
        });
        await f.grant({
          calendarEventId: f.ids.event,
          granteeUserId: f.teammate.userId,
        });
      });
      expect((yield* remaining()).length).toBe(4);
      yield* run(() =>
        f.db.delete(mailThread).where(eq(mailThread.id, f.ids.thread))
      );
      expect((yield* remaining()).length).toBe(3);
      yield* run(() =>
        f.db
          .delete(chatConversation)
          .where(eq(chatConversation.id, f.ids.conversation))
      );
      expect((yield* remaining()).length).toBe(2);
      yield* run(() => f.db.delete(user).where(eq(user.id, f.teammate.userId)));
      expect((yield* remaining()).length).toBe(1);
      yield* run(() =>
        f.db.delete(calendarEvent).where(eq(calendarEvent.id, f.ids.event))
      );
      expect(yield* remaining()).toEqual([]);
      yield* run(() => f.grant({ contactId: f.ids.contact }));
      yield* run(() =>
        f.db.delete(organization).where(eq(organization.id, f.organizationId))
      );
      expect(yield* remaining()).toEqual([]);
    })
  );

  it.effect(
    "lists, list items, canvases and view-only links are grantable in their own tenant",
    () =>
      Effect.gen(function* () {
        const f = yield* seed("link");
        const other = yield* seed("link_other");
        const list = {
          chatWorkspaceId: f.ids.workspace,
          chatFileId: f.ids.list,
        };
        const rows = yield* run(async () => [
          ...(await f.grant({ ...list, granteeUserId: f.teammate.userId })),
          ...(await f.grant({ ...list, chatItemId: "Rec1" })),
          ...(await f.grant({
            documentId: f.ids.document,
            linkTokenHash: "h1",
          })),
        ]);
        expect(rows.map((row) => [row.objectId, row.granteeKey])).toEqual([
          [`${f.ids.workspace}:${f.ids.list}`, f.teammate.userId],
          [`${f.ids.workspace}:${f.ids.list}.Rec1`, ""],
          [f.ids.document, "h1"],
        ]);
        expect(yield* refused(() => f.grant({ chatFileId: f.ids.list }))).toBe(
          "object_id"
        );
        expect(
          yield* refused(() =>
            f.grant({ mailThreadId: f.ids.thread, chatItemId: "Rec1" })
          )
        ).toBe("access_grants_chat_file");
        expect(
          yield* refused(() => f.grant({ mailThreadId: f.ids.thread, ...list }))
        ).toBe("access_grants_one_object");
        expect(
          yield* refused(() =>
            f.grant({
              mailThreadId: f.ids.thread,
              granteeUserId: f.teammate.userId,
              linkTokenHash: "h2",
            })
          )
        ).toBe("access_grants_one_grantee");
        expect(
          yield* refused(() =>
            f.grant({
              mailThreadId: f.ids.thread,
              linkTokenHash: "h2",
              level: "reply",
            })
          )
        ).toBe("access_grants_link_view");
        expect(
          yield* refused(() =>
            f.grant({ mailThreadId: f.ids.thread, linkTokenHash: "h1" })
          )
        ).toBe("access_grants_link_idx");
        expect(
          yield* refused(() => f.grant({ documentId: other.ids.document }))
        ).toBe("access_grants_document_fk");
        expect(
          yield* refused(() =>
            f.grant({
              chatWorkspaceId: other.ids.workspace,
              chatFileId: other.ids.list,
            })
          )
        ).toBe("access_grants_chat_file_fk");
        yield* run(async () => {
          await f.db
            .delete(chatFile)
            .where(eq(chatFile.externalId, f.ids.list));
          await f.db.delete(fileNode).where(eq(fileNode.id, f.ids.document));
        });
        expect(
          yield* run(() =>
            f.db
              .select()
              .from(accessGrant)
              .where(eq(accessGrant.organizationId, f.organizationId))
          )
        ).toEqual([]);
      })
  );

  it.effect("a sharer's account deletion keeps the grant with no sharer", () =>
    Effect.gen(function* () {
      const f = yield* seed("sharer");
      const [row] = yield* run(() =>
        f.grant({ contactId: f.ids.contact, grantedBy: f.teammate.userId })
      );
      yield* run(() => f.db.delete(user).where(eq(user.id, f.teammate.userId)));
      const [after] = yield* run(() =>
        f.db
          .select()
          .from(accessGrant)
          .where(eq(accessGrant.id, row?.id ?? ""))
      );
      expect(after?.grantedBy).toBeNull();
    })
  );

  it.effect(
    "access events outlive their object and actor, and only take known actions",
    () =>
      Effect.gen(function* () {
        const f = yield* seed("events");
        const event = (
          values: Partial<typeof accessEvent.$inferInsert> & {
            readonly id: string;
          }
        ) =>
          f.db.insert(accessEvent).values({
            organizationId: f.organizationId,
            action: "viewed",
            objectId: f.ids.thread,
            at,
            ...values,
            id: values.id as typeof accessEvent.$inferInsert.id,
          });
        yield* run(async () => {
          await event({
            id: "aev_events_1",
            action: "granted",
            actorUserId: f.teammate.userId,
            grantId: "grt_events_gone",
          });
          await event({
            id: "aev_events_2",
            metadata: { teamId: "T1", referralCode: "r1" },
          });
        });
        expect(
          yield* refused(() =>
            event({
              id: "aev_events_3",
              action: "deleted" as typeof accessEvent.$inferInsert.action,
            })
          )
        ).toBe("access_events_action_check");
        yield* run(async () => {
          await f.db.delete(mailThread).where(eq(mailThread.id, f.ids.thread));
          await f.db.delete(user).where(eq(user.id, f.teammate.userId));
        });
        const rows = yield* run(() =>
          f.db
            .select()
            .from(accessEvent)
            .where(eq(accessEvent.objectId, f.ids.thread))
            .orderBy(accessEvent.id)
        );
        expect(
          rows.map((row) => [row.action, row.actorUserId, row.metadata])
        ).toEqual([
          ["granted", null, null],
          ["viewed", null, { teamId: "T1", referralCode: "r1" }],
        ]);
        yield* run(() =>
          f.db.delete(organization).where(eq(organization.id, f.organizationId))
        );
        expect(
          yield* run(() =>
            f.db
              .select()
              .from(accessEvent)
              .where(eq(accessEvent.organizationId, f.organizationId))
          )
        ).toEqual([]);
      })
  );
});
