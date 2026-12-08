import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto";
import {
  mailAccount,
  mailMessage,
  account as oauthAccount,
} from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { MailAccountId, MailMessageId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { asc, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import type { ProviderMessage } from "../src/ports/mail-provider";
import { MailStore, MailStoreLive } from "../src/repositories/mail-store";

const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 0, minute));
const cursor = (id: number) => ({
  _tag: "Gmail" as const,
  historyId: BigInt(id),
});
const header = (
  id: string,
  minute = 20,
  labelIds: readonly string[] = ["INBOX"]
): ProviderMessage => ({
  providerMessageId: id,
  providerThreadId: "thread",
  from: "sender@example.com",
  to: "owner@example.com",
  cc: "",
  headers: {},
  labelIds,
  subject: "Synthetic mail",
  snippet: "",
  internalDate: at(minute),
});

const Harness = MailStoreLive.pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

it.layer(Harness)("Gmail inbound provenance", (it) => {
  it.effect(
    "marks only eligible first inserts atomically with history progress",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const store = yield* MailStore;
        const viewer = yield* seedOrganization("gmail-additions");
        const accountId = MailAccountId.make("macc_gmail_additions");
        yield* Effect.promise(async () => {
          await db.insert(oauthAccount).values({
            id: "gmail-grant",
            providerId: "gmail",
            accountId: "gmail-subject",
            userId: viewer.userId,
            createdAt: at(0),
            updatedAt: at(0),
          });
          await db.insert(mailAccount).values({
            id: accountId,
            organizationId: viewer.organizationId,
            userId: viewer.userId,
            authAccountId: "gmail-grant",
            provider: "gmail",
            email: "owner@example.com",
            status: "Live",
            syncCursor: { _tag: "Gmail", historyId: "100" },
            backfillCompletedAt: at(10),
            createdAt: at(0),
            updatedAt: at(10),
          });
        });
        const account = yield* store.load(accountId);
        if (!account) {
          return yield* Effect.die("account missing");
        }
        let writes = 0;
        const apply = (
          through: number,
          headers: readonly ProviderMessage[],
          additions?: readonly (readonly [string, string])[],
          deleted: readonly string[] = [],
          fixedMessageId?: MailMessageId,
          syncState = account
        ) =>
          store.applyChanges(
            syncState,
            {
              cursor: cursor(through),
              deleted,
              headers: headers.map((message) => {
                const historyId = additions?.find(
                  ([id]) => id === message.providerMessageId
                )?.[1];
                if (
                  historyId === undefined ||
                  message.providerMessageId === "missing-history"
                ) {
                  return message;
                }
                return { gmailHistoryId: historyId, ...message };
              }),
              relabeled: [],
              synced: "all",
              ...(additions && { gmailAdditions: new Map(additions) }),
            },
            headers.map(() => ({
              threadId: "mthr_gmail_additions",
              messageId:
                fixedMessageId ??
                MailMessageId.make(`mmsg_gmail_additions_${++writes}`),
            })),
            at(30)
          );
        const receipts = () =>
          Effect.promise(() =>
            db
              .select({
                id: mailMessage.providerMessageId,
                added: mailMessage.gmailAddedHistoryId,
              })
              .from(mailMessage)
              .where(eq(mailMessage.accountId, accountId))
              .orderBy(asc(mailMessage.providerMessageId))
          ).pipe(
            Effect.map((rows) => rows.map(({ id, added }) => [id, added]))
          );

        yield* Effect.promise(() =>
          db
            .update(mailAccount)
            .set({ status: "Backfilling" })
            .where(eq(mailAccount.id, accountId))
        );
        yield* apply(101, [header("backfill")], [["backfill", "101"]]);
        yield* Effect.promise(() =>
          db
            .update(mailAccount)
            .set({ status: "Live" })
            .where(eq(mailAccount.id, accountId))
        );
        yield* apply(105, [header("recovery")]);
        yield* apply(
          110,
          [header("label-only"), header("fresh-import")],
          [["fresh-import", "109"]]
        );
        expect((yield* store.load(accountId))?.cursor).toEqual(cursor(110));
        yield* apply(
          120,
          [
            { ...header("backfill"), snippet: "Changed content" },
            header("old-import", 9),
            header("future-date", 31),
            header("sent", 20, ["INBOX", "SENT"]),
            header("draft", 20, ["INBOX", "DRAFT"]),
            header("archived", 20, ["IMPORTANT"]),
            header("spam", 20, ["INBOX", "SPAM"]),
            header("out-of-page"),
            header("missing-history"),
            { ...header("later-inbox-relabel"), gmailHistoryId: "125" },
            header("next-page"),
          ],
          [
            ["backfill", "111"],
            ["old-import", "112"],
            ["future-date", "113"],
            ["sent", "114"],
            ["draft", "115"],
            ["archived", "116"],
            ["spam", "117"],
            ["out-of-page", "121"],
            ["missing-history", "118"],
            ["later-inbox-relabel", "119"],
            ["next-page", "120"],
          ]
        );
        yield* apply(
          110,
          [header("fresh-import"), header("replay")],
          [
            ["fresh-import", "109"],
            ["replay", "110"],
          ]
        );
        expect((yield* store.load(accountId))?.cursor).toEqual(cursor(120));

        const rolledBack = yield* Effect.exit(
          apply(
            125,
            [header("rollback")],
            [["rollback", "125"]],
            [],
            MailMessageId.make("mmsg_gmail_additions_1")
          )
        );
        expect(rolledBack._tag).toBe("Failure");
        expect((yield* store.load(accountId))?.cursor).toEqual(cursor(120));

        expect(yield* receipts()).toContainEqual(["next-page", "120"]);
        yield* apply(126, [], undefined, ["next-page"]);
        yield* apply(120, [header("next-page")], [["next-page", "120"]]);

        yield* Effect.promise(() =>
          db
            .update(mailAccount)
            .set({ updatedAt: at(24) })
            .where(eq(mailAccount.id, accountId))
        );
        yield* apply(127, [header("stale-job", 25)], [["stale-job", "127"]]);
        const reconnected = yield* store.load(accountId);
        if (!reconnected) {
          return yield* Effect.die("account missing after reconnect");
        }
        yield* apply(
          129,
          [header("before-reconnect", 23), header("after-reconnect", 25)],
          [
            ["before-reconnect", "128"],
            ["after-reconnect", "129"],
          ],
          [],
          undefined,
          reconnected
        );

        yield* Effect.promise(() =>
          db
            .update(oauthAccount)
            .set({ gmailGrantGeneration: null })
            .where(eq(oauthAccount.id, "gmail-grant"))
        );
        const legacy = yield* store.load(accountId);
        if (legacy?.gmailGrantGeneration !== null) {
          return yield* Effect.die("legacy grant missing");
        }
        yield* Effect.promise(() =>
          db
            .update(oauthAccount)
            .set({ accessToken: "replacement" })
            .where(eq(oauthAccount.id, "gmail-grant"))
        );
        yield* apply(
          130,
          [header("stale-grant")],
          [["stale-grant", "130"]],
          [],
          undefined,
          reconnected
        );
        yield* apply(
          130,
          [header("stale-legacy-grant")],
          [["stale-legacy-grant", "130"]],
          [],
          undefined,
          legacy
        );
        expect((yield* store.load(accountId))?.cursor).toEqual(cursor(129));
        const replacement = yield* store.load(accountId);
        if (!replacement) {
          return yield* Effect.die("account missing after grant replacement");
        }
        expect(replacement.gmailGrantGeneration).not.toBe(
          reconnected.gmailGrantGeneration
        );
        yield* apply(
          131,
          [header("replacement", 26)],
          [["replacement", "131"]],
          [],
          undefined,
          replacement
        );

        yield* Effect.promise(() =>
          db.delete(oauthAccount).where(eq(oauthAccount.id, "gmail-grant"))
        );
        yield* apply(
          132,
          [header("revoked")],
          [["revoked", "132"]],
          [],
          undefined,
          replacement
        );
        expect((yield* store.load(accountId))?.cursor).toEqual(cursor(131));
        expect(yield* receipts()).toEqual([
          ["after-reconnect", "129"],
          ["archived", null],
          ["backfill", null],
          ["before-reconnect", null],
          ["draft", null],
          ["fresh-import", "109"],
          ["future-date", null],
          ["label-only", null],
          ["later-inbox-relabel", null],
          ["missing-history", null],
          ["next-page", null],
          ["old-import", null],
          ["out-of-page", null],
          ["recovery", null],
          ["replacement", "131"],
          ["replay", null],
          ["sent", null],
          ["spam", null],
          ["stale-job", null],
        ]);
      })
  );
});
