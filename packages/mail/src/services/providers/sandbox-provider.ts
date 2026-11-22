import { Database } from "@avazal/db/client";
import { mailAccount, organization, user } from "@avazal/db/schema";
import { makeId } from "@avazal/schema/ids/make-id";
import type { MailAccountId } from "@avazal/schema/mail/events";
import {
  EmailAddress,
  formatAddress,
} from "@avazal/schema/mail/sending/recipient";
import type { SendAsAliases } from "@avazal/schema/mail/sending/send-as";
import { Transient } from "@avazal/schema/providers/errors";
import { eq } from "drizzle-orm";
import { DateTime, Duration, Effect, Schema } from "effect";
import type { SyncCursor } from "../../domain/cursor";
import { topContentType } from "../../domain/mime/mime";
import type { ResolvedEmail } from "../../domain/mime/outgoing";
import type {
  Changes,
  MailProviderShape,
  ProviderMailbox,
  ProviderMessage,
} from "../../ports/mail-provider";
import { MailStore } from "../../repositories/mail-store";
import { newIdsFor } from "../sync/new-ids";
import { SandboxInbox } from "./sandbox-inbox";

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

const addressHeader = (recipients: ResolvedEmail["cc"]) =>
  recipients.map(formatAddress).join(", ");

export const makeSandboxProvider = Effect.gen(function* () {
  const db = yield* Database;
  const store = yield* MailStore;
  const inbox = yield* SandboxInbox;

  const latestCursor = Effect.map(
    inbox.latest,
    (historyId): SyncCursor => ({ _tag: "Sandbox", historyId })
  );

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
      const at = yield* DateTime.nowAsDate;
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
        labelIds: ["SENT"],
        internalDate: at,
        headers: {
          "message-id": email.messageId,
          "content-type": topContentType(email),
          ...optionalHeader("in-reply-to", email.threading?.inReplyTo),
          ...optionalHeader(
            "references",
            email.threading?.references?.join(" ")
          ),
        },
      };
      const [stored] = yield* store.applyChanges(
        account,
        {
          headers: [header],
          relabeled: [],
          deleted: [],
          cursor: undefined,
          synced: "all",
        },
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

  const mailbox = (accountId: MailAccountId): ProviderMailbox => ({
    profile: () =>
      Effect.zipWith(owner(accountId), latestCursor, ({ email }, cursor) => ({
        email,
        cursor,
      })),
    ensureWatch: () =>
      Effect.zipWith(DateTime.nowAsDate, latestCursor, (at, cursor) => ({
        expiresAt: new Date(at.getTime() + Duration.toMillis(WATCH_LIFETIME)),
        cursor,
      })),
    stopWatch: () => Effect.void,
    revokeAccess: () => Effect.void,
    pullChanges: (cursor) =>
      Effect.zipWith(
        inbox.since(accountId, cursor.historyId),
        inbox.latest,
        (upserted, latest): Changes => ({
          cursor: {
            _tag: "Sandbox",
            historyId: latest > cursor.historyId ? latest : cursor.historyId,
          },
          upserted,
          deleted: [],
          relabeled: [],
          next: undefined,
        })
      ),
    listPage: () =>
      Effect.succeed({ providerMessageIds: [], nextPageToken: undefined }),
    fetchMessages: (providerMessageIds) =>
      inbox.messages(accountId, providerMessageIds),
    fetchAttachment: () => Effect.succeedNone,
    fetchAttachments: () => Effect.succeed([]),
    fetchBodies: (providerMessageIds) =>
      inbox.messages(accountId, providerMessageIds),
    modify: () => Effect.void,
    findByMessageId: (messageId) =>
      store
        .sentByRfc822Id(accountId, messageId)
        .pipe(Effect.withSpan("SandboxProvider.findByMessageId")),
    send: (email) => record(accountId, email),
    sendAs: () => primaryAlias(accountId),
  });

  return { mailbox } satisfies MailProviderShape;
});
