import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { type SQL, sql, TransactionRollbackError } from "drizzle-orm";
import { Deferred, Effect, Fiber } from "effect";

const scope = "https://www.googleapis.com/auth/gmail.modify";
const history = "18446744073709551614";
const cursor = "18446744073709551615";
const email = "test@example.com";
const armed = "2026-12-08T12:00:00.000Z";
const arrived = "2026-12-08T12:00:01.000Z";
const before = "2026-12-08T11:00:00.000Z";
const otherGrant = "4db6de6e-3e84-4004-a316-f8bc5b751069";

const seed = Effect.fn("GmailSettlementTest.seed")(function* (name: string) {
  const db = yield* Database;
  const { organizationId } = yield* seedOrganization(name);
  const { userId, memberId } = yield* seedMember(
    organizationId,
    `${name}-user`
  );
  const oauth = `oauth_${name}`;
  const mailbox = `mailbox_${name}`;
  const thread = `thread_${name}`;
  const message = `message_${name}`;
  const {
    rows: [grant],
  } = yield* Effect.promise(() =>
    db.execute<{ generation: string; version: string }>(sql`
      insert into public.account (id, user_id, provider_id, account_id, scope, access_token, created_at, updated_at)
      values (${oauth}, ${userId}, 'gmail', 'provider-account', ${`openid,\t${scope} email`}, 'synthetic-token', ${before}, ${before})
      returning gmail_grant_generation as generation, gmail_credential_version as version
    `)
  );
  if (!grant) {
    return yield* Effect.dieMessage("expected Gmail grant");
  }
  yield* Effect.promise(async () => {
    await db.execute(sql`
      insert into public.mail_accounts
        (id, organization_id, user_id, auth_account_id, provider, email, status, scope, backfill_completed_at, sync_cursor, created_at, updated_at)
      values (${mailbox}, ${organizationId}, ${userId}, ${oauth}, 'gmail', ${email}, 'Live', ${scope}, ${before},
        jsonb_build_object('_tag', 'Gmail', 'historyId', ${cursor}::text), ${before}, ${before})
    `);
    await db.execute(sql`
      insert into public.mail_threads (id, organization_id, account_id, provider_thread_id, subject, snippet, last_message_at)
      values (${thread}, ${organizationId}, ${mailbox}, 'provider-thread', ''::bytea, ''::bytea, ${arrived})
    `);
    await db.execute(sql`
      insert into public.mail_messages
        (id, organization_id, account_id, thread_id, provider_message_id, from_address, to_address, cc_address, headers, subject, snippet,
        gmail_added_grant_generation, gmail_added_history_id, internal_date, synced_at)
      values (${message}, ${organizationId}, ${mailbox}, ${thread}, 'provider-message', ''::bytea, ''::bytea, ''::bytea, ''::bytea, ''::bytea, ''::bytea,
        ${grant.generation}, ${history}, ${arrived}, ${arrived})
    `);
  });
  const claim = {
    organizationId,
    userId,
    mailbox,
    oauth,
    generation: grant.generation,
    email,
    providerMessageId: "provider-message" as string | null,
    floor: "18446744073709551613",
    at: armed,
  };
  return {
    claim,
    mailbox,
    memberId,
    message,
    oauth,
    organizationId,
    userId,
    version: grant.version,
  };
});

type Claim = Effect.Effect.Success<ReturnType<typeof seed>>["claim"];
type Reader = Pick<typeof Database.Service, "execute">;

const query = (
  {
    organizationId,
    userId,
    mailbox,
    oauth,
    generation,
    email,
    providerMessageId,
    floor,
    at,
  }: Claim,
  version?: string
) =>
  sql`select public.gmail_in_avazal_can_settle(${organizationId}, ${userId}, ${mailbox}, ${oauth}, ${generation}, ${email}, ${providerMessageId}, ${floor}, ${at}, ${version ?? null}::uuid) as allowed`;
const settle = async (db: Reader, claim: Claim, version?: string) =>
  (await db.execute<{ allowed: boolean }>(query(claim, version))).rows[0]
    ?.allowed;

it.live(TestDatabase)("Gmail In Avazal settlement", (it) => {
  it.effect(
    "accepts only the same tenant, owner, mailbox, grant and message after both arm bounds",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { claim } = yield* seed("bounds");
        yield* Effect.promise(async () => {
          expect(await settle(db, claim)).toBe(true);
          for (const mismatch of [
            { organizationId: OrganizationId.make("wrong") },
            { userId: UserId.make("wrong") },
            { mailbox: "wrong" },
            { oauth: "wrong" },
            { generation: otherGrant },
            { email: "other@example.com" },
            { providerMessageId: "" },
            { providerMessageId: "wrong" },
            { floor: history },
            { floor: "1e1" },
            { at: arrived },
          ]) {
            expect(await settle(db, { ...claim, ...mismatch })).toBe(false);
          }
        });
      })
  );

  it.effect(
    "arms without a receipt only when the provider profile has caught up",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { claim, mailbox, message, version } = yield* seed("arm");
        const arm = { ...claim, providerMessageId: null, floor: cursor };
        yield* Effect.promise(async () => {
          await db.execute(
            sql`delete from public.mail_messages where id = ${message}`
          );
          expect(await settle(db, claim)).toBe(false);
          expect(await settle(db, arm, version)).toBe(true);
          expect(await settle(db, arm, otherGrant)).toBe(false);
          expect(await settle(db, { ...arm, email: email.toUpperCase() })).toBe(
            true
          );
          expect(
            await settle(db, { ...arm, floor: "18446744073709551616" })
          ).toBe(true);
          expect(await settle(db, { ...arm, floor: history })).toBe(false);
          expect(await settle(db, { ...arm, oauth: "wrong" })).toBe(false);
          expect(await settle(db, { ...arm, generation: otherGrant })).toBe(
            false
          );
          expect(await settle(db, { ...arm, email: "other@example.com" })).toBe(
            false
          );
          await db.execute(
            sql`update public.mail_accounts set disconnect_started_at = ${arrived} where id = ${mailbox}`
          );
          expect(await settle(db, arm)).toBe(false);
        });
      })
  );

  it.effect(
    "rejects ineligible state or receipt even when the settlement still names the mailbox",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const {
          claim,
          mailbox,
          message,
          oauth,
          memberId,
          organizationId,
          userId,
        } = yield* seed("state");
        const setMailbox = (set: SQL) =>
          sql`update public.mail_accounts set ${set} where id = ${mailbox}`;
        const setReceipt = (set: SQL) =>
          sql`update public.mail_messages set ${set} where id = ${message}`;
        yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            for (const change of [
              setMailbox(sql`scope = ${`${scope}.extra`}`),
              setMailbox(sql`status = 'Disconnected'`),
              setMailbox(sql`disconnect_started_at = ${arrived}`),
              setMailbox(sql`backfill_completed_at = null`),
              setMailbox(
                sql`sync_cursor = '{"_tag":"Gmail","historyId":"broken"}'`
              ),
              setMailbox(
                sql`sync_cursor = '{"_tag":"Gmail","historyId":"18446744073709551613"}'`
              ),
              sql`update public.account set scope = null where id = ${oauth}`,
              sql`update public.account set access_token = 'replacement' where id = ${oauth}`,
              setReceipt(sql`gmail_added_history_id = null`),
              setReceipt(sql`gmail_added_history_id = '1e40'`),
              setReceipt(sql`gmail_added_grant_generation = ${otherGrant}`),
              setReceipt(sql`internal_date = ${before}`),
              sql`delete from public.member where id = ${memberId}`,
              sql`insert into public.member_departures (organization_id, user_id, departed_at) values (${organizationId}, ${userId}, ${arrived})`,
            ]) {
              await tx.execute(sql`savepoint change`);
              await tx.execute(change);
              expect(await settle(tx, claim)).toBe(false);
              await tx.execute(sql`rollback to savepoint change`);
              await tx.execute(sql`release savepoint change`);
            }
            expect(await settle(tx, claim)).toBe(true);
          })
        );
      })
  );

  it.effect(
    "grants only the settlement function to Ledger, not to another role",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { claim } = yield* seed("roles");
        const migration = yield* Effect.promise(() =>
          Bun.file(
            new URL(
              "../drizzle/0152_gmail_in_avazal_settlement.sql",
              import.meta.url
            )
          ).text()
        );
        yield* Effect.promise(() =>
          db
            .transaction(async (tx) => {
              await tx.execute(
                sql`do $$ begin create role ledger_runtime; exception when duplicate_object then null; end $$`
              );
              await tx.execute(sql`create role gmail_settlement_unprivileged`);
              await tx.execute(
                sql`drop function public.gmail_in_avazal_can_settle(text, text, text, text, uuid, text, text, text, timestamptz, uuid)`
              );
              await tx.execute(sql.raw(migration));
              await expect(
                tx.transaction(async (other) => {
                  await other.execute(
                    sql`set local role gmail_settlement_unprivileged`
                  );
                  await settle(other, claim);
                })
              ).rejects.toMatchObject({ cause: { code: "42501" } });
              await tx.execute(sql`set local role ledger_runtime`);
              await tx.execute(sql`set local search_path = pg_temp`);
              expect(await settle(tx, claim)).toBe(true);
              for (const select of [
                sql`select access_token from public.account`,
                sql`select * from public.mail_accounts`,
                sql`select * from public.mail_messages`,
              ]) {
                await expect(
                  tx.transaction((runtime) => runtime.execute(select))
                ).rejects.toMatchObject({ cause: { code: "42501" } });
              }
              tx.rollback();
            })
            .catch((error) => {
              if (!(error instanceof TransactionRollbackError)) {
                throw error;
              }
            })
        );
      })
  );

  it.effect(
    "waits on the OAuth row without holding the mailbox, then sees the committed disconnect",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { claim, oauth, mailbox } = yield* seed("race");
        const locked = yield* Deferred.make<number>();
        const finish = yield* Deferred.make<void>();
        const disconnect = yield* Effect.fork(
          Effect.promise(() =>
            db.transaction(async (tx) => {
              await tx.execute(sql`set local lock_timeout = '3s'`);
              const {
                rows: [row],
              } = await tx.execute<{ pid: number }>(
                sql`select pg_backend_pid() as pid from public.account where id = ${oauth} for update`
              );
              if (!row) {
                throw new Error("expected OAuth row");
              }
              await Effect.runPromise(Deferred.succeed(locked, row.pid));
              await Effect.runPromise(Deferred.await(finish));
              await tx.execute(
                sql`update public.mail_accounts set disconnect_started_at = ${arrived} where id = ${mailbox}`
              );
            })
          )
        );
        const pid = yield* Deferred.await(locked).pipe(
          Effect.timeout("3 seconds")
        );
        const settlement = yield* Effect.fork(
          Effect.promise(() => settle(db, claim))
        );
        const waiting = yield* Effect.promise(() =>
          db.execute<{ blocked: boolean }>(sql`
        select exists (select 1 from pg_stat_activity where ${pid} = any(pg_blocking_pids(pid))) as blocked
      `)
        ).pipe(
          Effect.map(({ rows }) => rows[0]?.blocked === true),
          Effect.delay("10 millis"),
          Effect.repeat({ until: (blocked) => blocked, times: 100 }),
          Effect.ensuring(Deferred.succeed(finish, undefined))
        );
        expect(waiting).toBe(true);
        yield* Fiber.join(disconnect);
        expect(yield* Fiber.join(settlement)).toBe(false);
      })
  );
});
