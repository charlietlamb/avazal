import { authorizedClient } from "@avazal/google-sync/services/google-api";
import type { SyncCursor } from "@avazal/mail/domain/cursor";
import { CursorExpired } from "@avazal/mail/domain/errors";
import type { MessageId } from "@avazal/mail/domain/mime/outgoing";
import {
  CAPTURED_HEADERS,
  type GmailProfileGrant,
  MailProvider,
  type PageRequest,
  type Priority,
  type ProviderMailbox,
  type SemanticOp,
} from "@avazal/mail/ports/mail-provider";
import { MailTokens } from "@avazal/mail/services/mailboxes/mail-tokens";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { AuthRevoked, Transient } from "@avazal/schema/providers/errors";
import { HttpClient, HttpClientRequest } from "@effect/platform";
import { Array as Arr, Effect, Layer, Option, type Schema } from "effect";
import { GmailConfig } from "./config";
import {
  type AttachmentPart,
  listedAttachments,
  receivedFiles,
} from "./messages/attachments";
import { missingInlineImages, toBody } from "./messages/body";
import { foldHistory } from "./messages/history";
import { folderLabel, OP_LABELS, toProviderMessage } from "./messages/messages";
import { verifiedAliases } from "./messages/send-as";
import { rawMessage, sendRequest } from "./messages/send-request";
import { revokeAccess } from "./revoke-access";
import { BATCH_SIZE, decodeBatch, encodeBatch } from "./transport/batch";
import {
  decodeJson,
  GMAIL_API_PATH,
  makeGmailTransport,
  transientRetry,
} from "./transport/gmail-transport";
import { type GmailMethod, GmailQuota } from "./transport/quota";
import { failureFor, modifyFailureFor } from "./transport/responses";
import {
  AttachmentBody,
  HistoryList,
  Message,
  MessageList,
  Profile,
  SendAsList,
  Sent,
  SentList,
  WatchResponse,
} from "./transport/wire";

const METADATA_QUERY = [
  "format=metadata",
  ...["From", "To", "Cc", "Subject", ...CAPTURED_HEADERS].map(
    (name) => `metadataHeaders=${encodeURIComponent(name)}`
  ),
].join("&");
const BATCH_BOUNDARY = "avazal_batch";
const MODIFY_BATCH_SIZE = 1000;
const HISTORY_PAGE_SIZE = 500;
const ATTACHMENT_CONCURRENCY = 4;

const notFoundAsTransient =
  (what: string) =>
  <A, E extends { readonly _tag: string }, R>(effect: Effect.Effect<A, E, R>) =>
    Effect.catchIf(
      effect,
      (error): error is Extract<E, { readonly _tag: "NotFound" }> =>
        error._tag === "NotFound",
      () => Effect.fail(new Transient({ reason: `gmail ${what} 404` }))
    );

const gmailCursor = (historyId: string): SyncCursor => ({
  _tag: "Gmail",
  historyId: BigInt(historyId),
});

export const makeGmailProvider = Effect.gen(function* () {
  const config = yield* GmailConfig;
  const http = yield* HttpClient.HttpClient;
  const tokens = yield* MailTokens;
  const quota = yield* GmailQuota;
  const revoke = revokeAccess(http, config, tokens);
  const client = authorizedClient(http, tokens, "gmail", config.requestTimeout);
  const api = `${config.gmailApiUrl}${GMAIL_API_PATH}`;
  const transport = makeGmailTransport(config, client, quota);

  const mailbox = (
    accountId: MailAccountId,
    priority: Priority
  ): ProviderMailbox => {
    const { authorized, readBody, callOnce, call } = transport(
      accountId,
      priority
    );

    const batchGet = (ids: readonly string[], query: string) =>
      Effect.gen(function* () {
        const request = HttpClientRequest.post(
          `${config.gmailApiUrl}/batch/gmail/v1`
        ).pipe(
          HttpClientRequest.bodyText(
            encodeBatch(
              BATCH_BOUNDARY,
              ids.map((id) => `${GMAIL_API_PATH}/messages/${id}?${query}`)
            ),
            `multipart/mixed; boundary=${BATCH_BOUNDARY}`
          )
        );
        const response = yield* authorized(request);
        const body = yield* readBody(response);
        if (response.status !== 200) {
          return yield* failureFor(
            response.status,
            body,
            response.headers["retry-after"]
          );
        }
        const messages: Message[] = [];
        for (const part of decodeBatch(
          response.headers["content-type"] ?? "",
          body
        )) {
          if (part.status === 200) {
            messages.push(yield* decodeJson(Message, part.body));
          } else if (part.status !== 404) {
            return yield* failureFor(part.status, part.body, undefined);
          }
        }
        return messages;
      }).pipe(
        quota.charge("messages.get", ids.length, priority, accountId),
        Effect.retry(transientRetry),
        Effect.catchTag("NotFound", () => Effect.succeed([]))
      );

    const batchModify = (ids: readonly string[], op: SemanticOp) =>
      Effect.gen(function* () {
        const response = yield* authorized(
          HttpClientRequest.post(`${api}/messages/batchModify`).pipe(
            HttpClientRequest.bodyUnsafeJson({ ids, ...OP_LABELS[op] })
          )
        );
        if (response.status !== 204 && response.status !== 200) {
          const body = yield* readBody(response);
          return yield* modifyFailureFor(
            response.status,
            body,
            response.headers["retry-after"]
          );
        }
      }).pipe(
        quota.charge("messages.batchModify", 1, priority, accountId),
        Effect.retry(transientRetry),
        Effect.catchTag("NotFound", () => Effect.void),
        Effect.annotateLogs({ accountId, op, messages: ids.length })
      );

    const fetchAll = (ids: readonly string[], query: string) =>
      Effect.forEach(Arr.chunksOf(ids, BATCH_SIZE), (chunk) =>
        batchGet(chunk, query)
      ).pipe(Effect.map(Arr.flatten));

    const attachment = (messageId: string, attachmentId: string) =>
      call(
        "messages.attachments.get",
        HttpClientRequest.get(
          `${api}/messages/${messageId}/attachments/${attachmentId}`
        ),
        AttachmentBody
      ).pipe(
        Effect.map(({ data }) => [[attachmentId, data] as const]),
        Effect.catchTag("NotFound", () => Effect.succeed([]))
      );

    const withBody = (message: Message) =>
      Effect.forEach(
        missingInlineImages(message),
        (attachmentId) => attachment(message.id, attachmentId),
        { concurrency: ATTACHMENT_CONCURRENCY }
      ).pipe(
        Effect.map((fetched) => ({
          ...toProviderMessage(message),
          body: {
            ...toBody(message, new Map(fetched.flat())),
            files: receivedFiles(message.payload),
          },
        }))
      );

    const listPage = (request: PageRequest) => {
      const label =
        request.label ??
        (request.folder ? folderLabel(request.folder) : undefined);
      return call(
        "messages.list",
        HttpClientRequest.get(`${api}/messages`).pipe(
          HttpClientRequest.setUrlParams({
            maxResults: String(request.pageSize ?? 100),
            ...(request.pageToken ? { pageToken: request.pageToken } : {}),
            ...(label ? { labelIds: label } : {}),
            ...(request.includeSpamTrash ? { includeSpamTrash: "true" } : {}),
            ...(request.after
              ? {
                  q: `after:${Math.floor(request.after.getTime() / 1000)}`,
                }
              : {}),
          })
        ),
        MessageList
      ).pipe(
        Effect.map((page) => ({
          providerMessageIds: page.messages.map((message) => message.id),
          nextPageToken: page.nextPageToken,
        })),
        notFoundAsTransient("list"),
        Effect.withSpan("GmailProvider.listPage")
      );
    };

    const historyPage = (startHistoryId: bigint, pageToken?: string) =>
      call(
        "history.list",
        HttpClientRequest.get(`${api}/history`).pipe(
          HttpClientRequest.setUrlParams({
            startHistoryId: startHistoryId.toString(),
            maxResults: String(HISTORY_PAGE_SIZE),
            ...(pageToken ? { pageToken } : {}),
          })
        ),
        HistoryList
      ).pipe(
        Effect.catchTag("NotFound", () => Effect.fail(new CursorExpired()))
      );

    const pullChanges = (cursor: SyncCursor, pageToken?: string) =>
      historyPage(cursor.historyId, pageToken).pipe(
        Effect.map((page) => {
          const reached = page.nextPageToken
            ? page.history.at(-1)?.id
            : page.historyId;
          return {
            ...foldHistory(page.history),
            cursor: reached === undefined ? cursor : gmailCursor(reached),
            next: page.nextPageToken,
          };
        }),
        Effect.withSpan("GmailProvider.pullChanges")
      );

    const post = <A, I>(
      method: GmailMethod,
      path: string,
      body: unknown,
      schema: Schema.Schema<A, I>
    ) =>
      call(
        method,
        HttpClientRequest.post(`${api}${path}`).pipe(
          HttpClientRequest.bodyUnsafeJson(body)
        ),
        schema
      ).pipe(notFoundAsTransient(path));

    const partData = (messageId: string, part: AttachmentPart) => {
      if (part.data !== undefined) {
        return Effect.succeed([part.data]);
      }
      if (part.attachmentId === undefined) {
        return Effect.succeed([]);
      }
      return Effect.map(attachment(messageId, part.attachmentId), (fetched) =>
        fetched.map(([, data]) => data)
      );
    };

    const fullMessage = (providerMessageId: string) =>
      call(
        "messages.get",
        HttpClientRequest.get(`${api}/messages/${providerMessageId}`).pipe(
          HttpClientRequest.setUrlParam("format", "full")
        ),
        Message
      );

    const partFile = (messageId: string, part: AttachmentPart) =>
      Effect.map(partData(messageId, part), (found) =>
        found.map((data) => ({
          filename: part.filename,
          contentType: part.contentType,
          bytes: new Uint8Array(Buffer.from(data, "base64url")),
        }))
      );

    const fetchAttachment = (providerMessageId: string, index: number) =>
      fullMessage(providerMessageId).pipe(
        Effect.flatMap((message) => {
          const part = listedAttachments(message.payload)[index];
          return part === undefined
            ? Effect.succeed([])
            : partFile(message.id, part);
        }),
        Effect.map(Arr.head),
        Effect.catchTag("NotFound", () => Effect.succeedNone),
        Effect.withSpan("GmailProvider.fetchAttachment"),
        Effect.annotateLogs({ providerMessageId, index })
      );

    const fetchAttachments = (providerMessageId: string) =>
      fullMessage(providerMessageId).pipe(
        Effect.flatMap((message) =>
          Effect.forEach(
            listedAttachments(message.payload),
            (part) => partFile(message.id, part),
            { concurrency: ATTACHMENT_CONCURRENCY }
          )
        ),
        Effect.map(Arr.flatten),
        Effect.catchTag("NotFound", () => Effect.succeed([])),
        Effect.withSpan("GmailProvider.fetchAttachments"),
        Effect.annotateLogs({ providerMessageId })
      );

    const findByMessageId = (messageId: MessageId) =>
      call(
        "messages.list",
        HttpClientRequest.get(`${api}/messages`).pipe(
          HttpClientRequest.setUrlParams({
            q: `rfc822msgid:${messageId}`,
            includeSpamTrash: "true",
            maxResults: "1",
          })
        ),
        SentList
      ).pipe(
        Effect.map(({ messages }) =>
          Option.map(Arr.head(messages), (message) => ({
            providerMessageId: message.id,
            providerThreadId: message.threadId,
          }))
        ),
        notFoundAsTransient("list"),
        Effect.withSpan("GmailProvider.findByMessageId"),
        Effect.annotateLogs({ messageId })
      );

    const profileCall = (grant: GmailProfileGrant | undefined) =>
      grant === undefined
        ? call
        : makeGmailTransport(
            config,
            authorizedClient(
              http,
              {
                accessToken: () => tokens.pinnedAccessToken(grant),
                refreshAccessToken: () => Effect.fail(new AuthRevoked()),
              },
              "gmail",
              config.requestTimeout
            ),
            quota
          )(accountId, priority).callOnce;

    return {
      profile: (grant) =>
        profileCall(grant)(
          "users.getProfile",
          HttpClientRequest.get(`${api}/profile`),
          Profile
        ).pipe(
          Effect.map((profile) => ({
            email: profile.emailAddress,
            cursor: gmailCursor(profile.historyId),
          })),
          notFoundAsTransient("profile"),
          Effect.withSpan("GmailProvider.profile")
        ),
      listPage,
      fetchMessages: (ids) =>
        fetchAll(ids, METADATA_QUERY).pipe(
          Effect.map((messages) => messages.map(toProviderMessage)),
          Effect.withSpan("GmailProvider.fetchMessages")
        ),
      fetchBodies: (ids) =>
        fetchAll(ids, "format=full").pipe(
          Effect.flatMap((messages) =>
            Effect.forEach(messages, withBody, {
              concurrency: ATTACHMENT_CONCURRENCY,
            })
          ),
          Effect.withSpan("GmailProvider.fetchBodies")
        ),
      pullChanges,
      ensureWatch: () =>
        Effect.gen(function* () {
          if (!config.pubsubTopic) {
            return yield* Effect.fail(
              new Transient({ reason: "Gmail push topic is not configured" })
            );
          }
          const watch = yield* post(
            "users.watch",
            "/watch",
            { topicName: config.pubsubTopic },
            WatchResponse
          );
          return {
            expiresAt: new Date(watch.expiration),
            cursor: gmailCursor(watch.historyId),
          };
        }).pipe(Effect.withSpan("GmailProvider.ensureWatch")),
      stopWatch: () =>
        Effect.gen(function* () {
          const response = yield* authorized(
            HttpClientRequest.post(`${api}/stop`)
          );
          if (response.status !== 204 && response.status !== 200) {
            const body = yield* readBody(response);
            return yield* failureFor(response.status, body, undefined);
          }
        }).pipe(
          quota.charge("users.stop", 1, priority, accountId),
          Effect.retry(transientRetry),
          Effect.catchTag("NotFound", () => Effect.void),
          Effect.withSpan("GmailProvider.stopWatch")
        ),
      revokeAccess: () => revoke(accountId),
      modify: (ids, op) =>
        Effect.forEach(
          Arr.chunksOf(ids, MODIFY_BATCH_SIZE),
          (chunk) => batchModify(chunk, op),
          { discard: true }
        ).pipe(Effect.withSpan("GmailProvider.modify")),
      findByMessageId,
      fetchAttachment,
      fetchAttachments,
      send: (email) =>
        Effect.flatMap(rawMessage(email), (raw) =>
          callOnce(
            "messages.send",
            sendRequest(config.gmailApiUrl, email, raw),
            Sent
          )
        ).pipe(
          notFoundAsTransient("send"),
          Effect.map((sent) => ({
            providerMessageId: sent.id,
            providerThreadId: sent.threadId,
          })),
          Effect.withSpan("GmailProvider.send"),
          Effect.annotateLogs({ messageId: email.messageId })
        ),
      sendAs: () =>
        call(
          "settings.sendAs.list",
          HttpClientRequest.get(`${api}/settings/sendAs`),
          SendAsList
        ).pipe(
          notFoundAsTransient("sendAs"),
          Effect.flatMap(({ sendAs }) => {
            const aliases = verifiedAliases(sendAs);
            return Arr.isNonEmptyReadonlyArray(aliases)
              ? Effect.succeed(aliases)
              : Effect.fail(new Transient({ reason: "gmail sendAs empty" }));
          }),
          Effect.withSpan("GmailProvider.sendAs")
        ),
    };
  };

  return MailProvider.of({ mailbox });
});

export const GmailProviderLive = Layer.effect(MailProvider, makeGmailProvider);
