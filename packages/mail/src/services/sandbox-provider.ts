import { lookupMatch } from "@avazal/crypto/blind-sql";
import { mailScope } from "@avazal/crypto/scope";
import { scopedKeyring } from "@avazal/crypto/scoped-keyring";
import { Database } from "@avazal/db/client";
import {
  mailAccount,
  mailMessage,
  mailThread,
  organization,
  user,
} from "@avazal/db/schema";
import { Transient } from "@avazal/google-sync/errors";
import { makeId } from "@avazal/ids";
import { EmailAddress, formatAddress } from "@avazal/schema/recipient";
import type { SendAsAliases } from "@avazal/schema/send-as";
import { and, eq } from "drizzle-orm";
import { Clock, Duration, Effect, Option, Schema } from "effect";
import type { MailAccountId } from "../domain/account";
import type { SyncCursor } from "../domain/cursor";
import { encodeMime } from "../domain/mime";
import type { MessageId, ResolvedEmail } from "../domain/outgoing";
import type {
  MailProviderShape,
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

const decodeEmail = Schema.decodeUnknown(EmailAddress);
const TOP_CONTENT_TYPE = /^Content-Type: (.+)$/m;

const contentTypeOf = (email: ResolvedEmail, at: Date) =>
  encodeMime(email, at).match(TOP_CONTENT_TYPE)?.[1] ?? "text/plain";

const addressHeader = (recipients: ResolvedEmail["cc"]) =>
  recipients.map(formatAddress).join(", ");

export const makeSandboxProvider = Effect.gen(function* () {
  const db = yield* Database;
  const store = yield* MailStore;
  const keyring = yield* scopedKeyring(mailScope);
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

  const primaryAlias = (accountId: MailAccountId) =>
    Effect.gen(function* () {
      const { email, name, organization: company } = yield* owner(accountId);
      const address = yield* decodeEmail(email).pipe(
        Effect.mapError(
          () => new Transient({ reason: "sandbox address invalid" })
        )
      );
      const aliases: SendAsAliases = [
        {
          email: address,
          displayName: name,
          isDefault: true,
          isPrimary: true,
          signature: `${name}\n${company}`,
        },
      ];
      return aliases;
    }).pipe(
      Effect.withSpan("SandboxProvider.sendAs"),
      Effect.annotateLogs({ accountId })
    );

  const record = (accountId: MailAccountId, email: ResolvedEmail) =>
    Effect.gen(function* () {
      const account = yield* store.load(accountId);
      if (!account) {
        return yield* new Transient({ reason: "sandbox account missing" });
      }
      const at = yield* now;
      const providerMessageId = yield* makeId("sandbox_msg");
      const providerThreadId =
        email.threading?.providerThreadId ?? (yield* makeId("sandbox_thr"));
      const header: ProviderMessage = {
        providerMessageId,
        providerThreadId,
        from: formatAddress(email.from),
        to: addressHeader(email.to),
        cc: addressHeader(email.cc),
        subject: email.subject,
        snippet: snippetOf(email.body.text),
        folder: "sent",
        labelIds: ["SENT"],
        unread: false,
        starred: false,
        internalDate: at,
        headers: {
          "message-id": email.messageId,
          "content-type": contentTypeOf(email, at),
          ...optionalHeader("in-reply-to", email.threading?.inReplyTo),
          ...optionalHeader(
            "references",
            email.threading?.references?.join(" ")
          ),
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
      yield* store.storeBodies(
        account,
        [
          {
            messageId: stored.id,
            text: email.body.text,
            html: null,
            deliveryReport: false,
            attachments: email.attachments.map(
              ({ filename, contentType, size }) => ({
                filename,
                contentType,
                size,
              })
            ),
          },
        ],
        at
      );
      yield* Effect.logInfo("sandbox send recorded").pipe(
        Effect.annotateLogs({
          providerMessageId,
          attachments: email.attachments.length,
          attachmentBytes: email.attachments.reduce(
            (total, file) => total + file.bytes.byteLength,
            0
          ),
        })
      );
      return { providerMessageId, providerThreadId };
    }).pipe(
      Effect.withSpan("SandboxProvider.send"),
      Effect.annotateLogs({ accountId })
    );

  const findSent = (accountId: MailAccountId, messageId: MessageId) =>
    Effect.flatMap(keyring.one(accountId), (keys) =>
      Effect.promise(() =>
        db
          .select({
            providerMessageId: mailMessage.providerMessageId,
            providerThreadId: mailThread.providerThreadId,
          })
          .from(mailMessage)
          .innerJoin(mailThread, eq(mailThread.id, mailMessage.threadId))
          .where(
            and(
              eq(mailMessage.accountId, accountId),
              lookupMatch(keys, mailMessage.rfc822Lookup, messageId)
            )
          )
          .limit(1)
      )
    ).pipe(
      Effect.map(([row]) => Option.fromNullable(row)),
      Effect.withSpan("SandboxProvider.findByMessageId"),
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
    fetchAttachment: () => Effect.succeedNone,
    fetchAttachments: () => Effect.succeed([]),
    fetchBodies: () => Effect.succeed([]),
    modify: () => Effect.void,
    findByMessageId: (messageId) => findSent(accountId, messageId),
    send: (email) => record(accountId, email),
    sendAs: () => primaryAlias(accountId),
  });

  return { mailbox } satisfies MailProviderShape;
});
