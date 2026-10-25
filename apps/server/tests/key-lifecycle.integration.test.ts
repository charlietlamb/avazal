import { expect } from "bun:test";
import { OrganizationDeletion } from "@avazal/auth/organization-deletion";
import { ChatAccounts } from "@avazal/chat/chat-accounts";
import { Keyring } from "@avazal/crypto/keyring";
import { chatScope, mailScope, orgScope } from "@avazal/crypto/scope";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { sealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import { Database } from "@avazal/db/client";
import { mailAccount, member, user } from "@avazal/db/schema";
import { Outcome } from "@avazal/jobs";
import { type MailAccountId, toMailAccountId } from "@avazal/mail/account";
import { MailThreads } from "@avazal/mail/sealed-tables";
import { ExternalId } from "@avazal/schema/chat-ids";
import { it } from "@avazal/testing/effect-test";
import { and, eq, ne } from "drizzle-orm";
import { Duration, Effect, Exit } from "effect";
import { finishWhenScopeDestroyed } from "../src/worker/destroyed-scope";
import { ApiHarness } from "./api-client";
import {
  destroyedFlags,
  keysOf,
  rawMessages,
  syncedMailbox,
} from "./key-probes";
import { messagesOf } from "./sealed-mail";
import { linkGmail, signUpWithSession } from "./worker-harness";

const organizationOfUser = (slug: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ organizationId: member.organizationId })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .where(eq(user.email, `${slug}@acme.test`))
    )
  ).pipe(Effect.map(([row]) => row?.organizationId ?? ""));

const seedMailbox = (organizationId: string, slug: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const [owner] = await db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, `${slug}@acme.test`));
      const id = toMailAccountId(`macc_${slug}`);
      const at = new Date(0);
      await db.insert(mailAccount).values({
        id,
        organizationId,
        userId: owner?.id ?? "",
        provider: "gmail",
        email: `${slug}@acme.test`,
        status: "Live",
        createdAt: at,
        updatedAt: at,
      });
      return id;
    })
  );

const linkedMailbox = (removed: MailAccountId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const [owner] = await db
        .select({ userId: mailAccount.userId })
        .from(mailAccount)
        .where(eq(mailAccount.id, removed));
      const [other] = await db
        .select({ id: mailAccount.id })
        .from(mailAccount)
        .where(
          and(
            eq(mailAccount.userId, owner?.userId ?? ""),
            ne(mailAccount.id, removed)
          )
        );
      return toMailAccountId(other?.id);
    })
  );

const sealThread = (accountId: MailAccountId) => [
  {
    accountId,
    providerThreadId: "thr_after_removal",
    subject: "late",
    snippet: "late",
  },
];

it.live(ApiHarness, 180_000)("key lifecycle", (it) => {
  it.effect(
    "removing a mailbox destroys its key: rows stay sealed but stop opening, late jobs finish, and reconnecting gets a fresh key",
    () =>
      Effect.gen(function* () {
        const { accountId, session } = yield* syncedMailbox("unlink", [
          "Quarterly numbers",
        ]);
        const scope = mailScope(accountId);
        const keyring = yield* Keyring;
        const before = (yield* keyring.forScope(scope)).current.id;

        const unlinked = yield* Effect.promise(() =>
          session.post("/api/auth/unlink-account", { providerId: "gmail" })
        );
        const reload = yield* Effect.either(keyring.forScope(scope));

        const sealed = yield* SealedTables;
        const unguarded = yield* Effect.exit(
          sealed.seal(MailThreads, sealThread(accountId))
        );
        const asyncSealed = yield* sealedTablesAsync;
        const late = yield* finishWhenScopeDestroyed(
          sealed
            .seal(MailThreads, sealThread(accountId))
            .pipe(Effect.as(Outcome.Defer(Duration.seconds(1))))
        );
        const lateInPromise = yield* finishWhenScopeDestroyed(
          Effect.promise(() =>
            asyncSealed.seal(MailThreads, sealThread(accountId))
          ).pipe(Effect.as(Outcome.Defer(Duration.seconds(1))))
        );
        const otherDefect = yield* Effect.exit(
          finishWhenScopeDestroyed(Effect.dieMessage("unrelated"))
        );

        yield* linkGmail("unlink", session);
        const reconnected = yield* linkedMailbox(accountId);
        const fresh = yield* keyring.forScope(mailScope(reconnected));

        expect({
          unlinked: unlinked.status,
          keys: yield* keysOf(scope),
          reload: reload._tag === "Left" ? reload.left._tag : "loaded",
          storedRows: yield* rawMessages(accountId),
          openedRows: (yield* messagesOf(accountId)).length,
          unguarded: Exit.isFailure(unguarded) ? "died" : "sealed",
          late,
          lateInPromise,
          otherDefect: Exit.isFailure(otherDefect) ? "died" : "finished",
          newMailbox: reconnected !== accountId,
          freshKey: fresh.current.id !== before,
        }).toEqual({
          unlinked: 200,
          keys: [{ id: before, retired: false, destroyed: true }],
          reload: "KeyDestroyed",
          storedRows: 1,
          openedRows: 0,
          unguarded: "died",
          late: Outcome.Done(),
          lateInPromise: Outcome.Done(),
          otherDefect: "died",
          newMailbox: true,
          freshKey: true,
        });
      })
  );

  it.effect(
    "organization deletion is refused over HTTP and the deletion hook destroys its org, chat workspace and mailbox keys",
    () =>
      Effect.gen(function* () {
        const session = yield* signUpWithSession("orgdelete");
        const organizationId = yield* organizationOfUser("orgdelete");
        const accountId = yield* seedMailbox(organizationId, "orgdelete");
        const workspaceId = yield* (yield* ChatAccounts).upsertWorkspace({
          organizationId,
          provider: "sandbox",
          externalId: ExternalId.make("T0ORGDELETE"),
          name: "Org delete",
          domain: null,
          iconUrl: null,
          ownAppId: null,
          plan: null,
          status: "live",
        });
        const keyring = yield* Keyring;
        const scopes = [
          orgScope(organizationId),
          chatScope(workspaceId),
          mailScope(accountId),
        ];
        yield* Effect.forEach(scopes, keyring.forScope);
        const live = yield* Effect.forEach(scopes, destroyedFlags);

        const refused = yield* Effect.promise(() =>
          session.post("/api/auth/organization/delete", { organizationId })
        );
        const kept = yield* Effect.forEach(scopes, destroyedFlags);
        const deletion = yield* OrganizationDeletion;
        yield* Effect.promise(() => deletion.beforeDelete(organizationId));

        expect({
          live,
          refused: refused.status,
          kept,
          after: yield* Effect.forEach(scopes, destroyedFlags),
        }).toEqual({
          live: [[false], [false], [false]],
          refused: 404,
          kept: [[false], [false], [false]],
          after: [[true], [true], [true]],
        });
      })
  );
});
