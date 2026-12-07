import { expect } from "bun:test";
import { Access, AccessLive } from "@avazal/access/access";
import { NoGrantsLive } from "@avazal/access/grant-levels";
import { ObjectPolicies, type ObjectPolicy } from "@avazal/access/policy";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto";
import { mailAccount, mailThread, member } from "@avazal/db/schema";
import {
  seedMailAccount,
  seedMember,
  seedOrganization,
} from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { MailThreadId } from "@avazal/schema/refs/object-summary";
import { it } from "@avazal/testing/effect-test";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { mailThreadPolicy } from "../../src/access/mail-thread-policy";
import { MailThreads } from "../../src/repositories/sealing/sealed-tables";

const unused = {
  live: () => {
    throw new Error("unused policy");
  },
  native: () => ({}),
  organization: () => sql`null`,
} satisfies ObjectPolicy<"Contact">;

const PoliciesLive = Layer.effect(
  ObjectPolicies,
  Effect.map(mailThreadPolicy, (MailThread) => ({
    MailThread,
    Contact: unused,
    CalendarEvent: unused,
    ChatConversation: unused,
  }))
);

const layer = AccessLive.pipe(
  Layer.provide(PoliciesLive),
  Layer.provide(NoGrantsLive),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const EPOCH = new Date(0);
type ThreadId = typeof MailThreadId.Type;
const threadOf = (slug: string): ThreadId => `mthr_${slug}`;

const seedWorld = (slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const owner = yield* seedOrganization(slug);
    const peer = yield* seedMember(owner.organizationId, `${slug}_peer`);
    const accountId = `macc_${slug}`;
    yield* seedMailAccount({
      id: accountId,
      organizationId: owner.organizationId,
      userId: owner.userId,
      email: `${slug}@example.com`,
    });
    const rows = yield* sealed.seal(MailThreads, [
      {
        id: threadOf(slug),
        organizationId: owner.organizationId,
        accountId,
        providerThreadId: slug,
        subject: "Hello",
        snippet: "Hi",
        lastMessageAt: EPOCH,
      },
    ]);
    yield* Effect.promise(() => db.insert(mailThread).values(rows));
    return { owner, peer, accountId, thread: threadOf(slug) };
  });

const levelOf = (
  principal: Parameters<typeof Access.Service.level>[0],
  id: ThreadId
) =>
  Effect.flatMap(Access, (access) =>
    access.level(principal, { _tag: "MailThread", id })
  );

it.layer(layer)("MailThread policy", (it) => {
  it.effect("the owner of a live account manages the thread", () =>
    Effect.gen(function* () {
      const { owner, peer, thread } = yield* seedWorld("own");
      expect(yield* levelOf(owner, thread)).toEqual(Option.some("manage"));
      expect(yield* levelOf(peer, thread)).toEqual(Option.none());
    })
  );

  it.effect("a disconnected account hides its threads", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const policy = yield* mailThreadPolicy;
      const { owner, accountId, thread } = yield* seedWorld("gone");
      yield* Effect.promise(() =>
        db
          .update(mailAccount)
          .set({ status: "Disconnected" })
          .where(eq(mailAccount.id, accountId))
      );
      expect(yield* levelOf(owner, thread)).toEqual(Option.none());
      const [row] = yield* Effect.promise(() =>
        db
          .select({ id: mailThread.id })
          .from(mailThread)
          .where(and(eq(mailThread.id, thread), policy.live(mailThread.id)))
      );
      expect(row).toBeUndefined();
    })
  );

  it.effect("a member who left loses native access", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { owner, thread } = yield* seedWorld("left");
      yield* seedMember(owner.organizationId, "left_heir", "owner");
      yield* Effect.promise(() =>
        db.delete(member).where(eq(member.id, owner.memberId))
      );
      expect(yield* levelOf(owner, thread)).toEqual(Option.none());
    })
  );

  it.effect("the same user acting in another organization gets nothing", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { owner, thread } = yield* seedWorld("home");
      const away = yield* seedOrganization("away");
      yield* Effect.promise(() =>
        db.insert(member).values({
          id: "member_home_away",
          organizationId: away.organizationId,
          userId: owner.userId,
          role: "member",
          createdAt: EPOCH,
        })
      );
      const elsewhere = { ...owner, organizationId: away.organizationId };
      expect(yield* levelOf(elsewhere, thread)).toEqual(Option.none());
    })
  );

  it.effect("filters an outer select over mail threads", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const access = yield* Access;
      const mine = yield* seedWorld("outer_mine");
      const theirs = yield* seedWorld("outer_theirs");
      const rows = yield* Effect.promise(() =>
        db
          .select({ id: mailThread.id })
          .from(mailThread)
          .where(
            and(
              inArray(mailThread.id, [mine.thread, theirs.thread]),
              access.where(mine.owner, "MailThread", mailThread.id)
            )
          )
      );
      expect(rows.map(({ id }) => id)).toEqual([mine.thread]);
    })
  );

  it.effect("reads each thread's organization inside an outer select", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const policy = yield* mailThreadPolicy;
      const mine = yield* seedWorld("org_mine");
      const theirs = yield* seedWorld("org_theirs");
      const rows = yield* Effect.promise(() =>
        db
          .select({
            id: mailThread.id,
            organizationId: policy.organization(mailThread.id),
          })
          .from(mailThread)
          .where(inArray(mailThread.id, [mine.thread, theirs.thread]))
          .orderBy(mailThread.id)
      );
      expect(rows).toEqual([
        { id: mine.thread, organizationId: mine.owner.organizationId },
        { id: theirs.thread, organizationId: theirs.owner.organizationId },
      ]);
      const [missing] = yield* Effect.promise(() =>
        db.execute<{ organizationId: string | null }>(
          sql`select ${policy.organization(sql`${threadOf("missing")}`)} as "organizationId"`
        )
      ).pipe(Effect.map(({ rows: found }) => found));
      expect(missing?.organizationId).toBeNull();
    })
  );
});
