import { SecretBox } from "@avazal/auth/secret-box";
import { Database } from "@avazal/db/client";
import { mailAccount, organization, user } from "@avazal/db/schema";
import { makeId } from "@avazal/ids";
import { eq } from "drizzle-orm";
import { Clock, Duration, Effect } from "effect";
import type { MailAccountId } from "../domain/account";
import type { SyncCursor } from "../domain/cursor";
import { Transient } from "../domain/errors";
import type {
  MailProviderShape,
  OutgoingMessage,
  ProviderMailbox,
  ProviderMessage,
} from "../ports/mail-provider";
import { MailStore } from "../repositories/mail-store";
import { newIdsFor } from "./sync-deps";

export const SANDBOX_PROVIDER_ID = "sandbox";
export const SANDBOX_CURSOR: SyncCursor = { _tag: "Sandbox", historyId: 0n };

const WATCH_LIFETIME = Duration.days(7);
const SNIPPET_CHARS = 200;
const WHITESPACE = /\s+/g;

const snippetOf = (text: string) =>
  text.replace(WHITESPACE, " ").trim().slice(0, SNIPPET_CHARS);

const optionalHeader = (name: string, value: string | undefined) =>
  value === undefined || value.trim() === "" ? {} : { [name]: value };

export const makeSandboxProvider = Effect.gen(function* () {
  const db = yield* Database;
  const store = yield* MailStore;
  const box = yield* SecretBox;
  const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

  const owner = (accountId: MailAccountId) =>
    Effect.promise(() =>
      db
        .select({
          email: mailAccount.email,
          name: user.name,
          organization: organization.name,
        })
        .from(mailAccount)
        .innerJoin(user, eq(user.id, mailAccount.userId))
        .innerJoin(
          organization,
          eq(organization.id, mailAccount.organizationId)
        )
        .where(eq(mailAccount.id, accountId))
    ).pipe(
      Effect.flatMap(([row]) =>
        row
          ? Effect.succeed({ ...row, email: row.email ?? "" })
          : Effect.fail(new Transient({ reason: "sandbox account missing" }))
      )
    );

  const record = (accountId: MailAccountId, message: OutgoingMessage) =>
    Effect.gen(function* () {
      const account = yield* store.load(accountId);
      if (!account) {
        return yield* new Transient({ reason: "sandbox account missing" });
      }
      const sender = yield* owner(accountId);
      const at = yield* now;
      const providerMessageId = yield* makeId("sandbox_msg");
      const providerThreadId =
        message.providerThreadId ?? (yield* makeId("sandbox_thr"));
      const header: ProviderMessage = {
        providerMessageId,
        providerThreadId,
        from: `${sender.name} <${sender.email}>`,
        to: message.to,
        cc: message.cc ?? "",
        subject: message.subject,
        snippet: snippetOf(message.text),
        folder: "sent",
        labelIds: ["SENT"],
        unread: false,
        starred: false,
        internalDate: at,
        headers: {
          "message-id": `<${providerMessageId}@sandbox.avazal.test>`,
          ...optionalHeader("in-reply-to", message.inReplyTo),
          ...optionalHeader("references", message.references),
        },
      };
      const [stored] = yield* store.applyChanges(
        account,
        { headers: [header], deleted: [], cursor: undefined, synced: "all" },
        yield* newIdsFor([header]),
        at
      );
      if (stored === undefined) {
        return yield* new Transient({ reason: "sandbox send not recorded" });
      }
      const sealedText = yield* box
        .seal(message.text)
        .pipe(Effect.mapError(({ reason }) => new Transient({ reason })));
      yield* store.storeBodies(
        account,
        [{ messageId: stored.id, sealedText, sealedHtml: null }],
        at
      );
      return { providerMessageId, providerThreadId };
    }).pipe(
      Effect.withSpan("SandboxProvider.send"),
      Effect.annotateLogs({ accountId })
    );

  const mailbox = (accountId: MailAccountId): ProviderMailbox => ({
    profile: () =>
      Effect.map(owner(accountId), ({ email }) => ({
        email,
        cursor: SANDBOX_CURSOR,
      })),
    ensureWatch: () =>
      Effect.map(now, (at) => ({
        expiresAt: new Date(at.getTime() + Duration.toMillis(WATCH_LIFETIME)),
        cursor: SANDBOX_CURSOR,
      })),
    stopWatch: () => Effect.void,
    pullChanges: () =>
      Effect.succeed({ cursor: SANDBOX_CURSOR, upserted: [], deleted: [] }),
    listPage: () =>
      Effect.succeed({ providerMessageIds: [], nextPageToken: undefined }),
    fetchMessages: () => Effect.succeed([]),
    fetchBodies: () => Effect.succeed([]),
    modify: () => Effect.void,
    createDraft: () =>
      Effect.all({
        providerMessageId: makeId("sandbox_msg"),
        providerThreadId: makeId("sandbox_thr"),
      }),
    send: (message) => record(accountId, message),
    signature: () =>
      Effect.map(
        owner(accountId),
        ({ name, organization: company }) => `${name}\n${company}`
      ),
  });

  return { mailbox } satisfies MailProviderShape;
});
