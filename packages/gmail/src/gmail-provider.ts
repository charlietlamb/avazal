import { AuthRevoked, Transient } from "@avazal/google-sync/errors";
import type { MailAccountId } from "@avazal/mail/account";
import type { SyncCursor } from "@avazal/mail/cursor";
import { CursorExpired } from "@avazal/mail/errors";
import {
  CAPTURED_HEADERS,
  MailProvider,
  type PageRequest,
  type Priority,
  type ProviderMailbox,
  type SemanticOp,
} from "@avazal/mail/mail-provider";
import { MailTokens } from "@avazal/mail/mail-tokens";
import { encodeMime } from "@avazal/mail/mime";
import type { MessageId, ResolvedEmail } from "@avazal/mail/outgoing";
import {
  HttpClient,
  HttpClientRequest,
  type HttpClientResponse,
} from "@effect/platform";
import {
  Array as Arr,
  Clock,
  Effect,
  Layer,
  Option,
  Redacted,
  Schedule,
  Schema,
} from "effect";
import {
  type AttachmentPart,
  listedAttachments,
  receivedFiles,
  uploadBody,
} from "./attachments";
import { BATCH_SIZE, decodeBatch, encodeBatch } from "./batch";
import { missingInlineImages, toBody } from "./body";
import { GmailConfig } from "./config";
import { emptyChangeSet, foldHistory } from "./history";
import { folderLabel, OP_LABELS, toProviderMessage } from "./messages";
import { type GmailMethod, GmailQuota } from "./quota";
import { failureFor, modifyFailureFor } from "./responses";
import { verifiedAliases } from "./send-as";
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
} from "./wire";

const API_PATH = "/gmail/v1/users/me";
const METADATA_QUERY = [
  "format=metadata",
  ...["From", "To", "Cc", "Subject", ...CAPTURED_HEADERS].map(
    (name) => `metadataHeaders=${encodeURIComponent(name)}`
  ),
].join("&");
const BATCH_BOUNDARY = "avazal_batch";
const MODIFY_BATCH_SIZE = 1000;
const ATTACHMENT_CONCURRENCY = 4;
const UPLOAD_THRESHOLD_BYTES = 5 * 1024 * 1024;
const NOT_BOUNDARY = /[^A-Za-z0-9]+/g;

const transientRetry = {
  schedule: Schedule.exponential("200 millis").pipe(
    Schedule.jittered,
    Schedule.intersect(Schedule.recurs(3))
  ),
  while: (error: { readonly _tag: string }) => error._tag === "Transient",
};

const decodeJson = <A, I>(schema: Schema.Schema<A, I>, body: string) =>
  Schema.decodeUnknown(Schema.parseJson(schema))(body).pipe(
    Effect.mapError(
      () => new Transient({ reason: "gmail response undecodable" })
    )
  );

const gmailCursor = (historyId: string): SyncCursor => ({
  _tag: "Gmail",
  historyId: BigInt(historyId),
});

const rawMessage = (email: ResolvedEmail) =>
  Effect.map(Clock.currentTimeMillis, (millis) =>
    encodeMime(email, new Date(millis), { bccHeader: true })
  );

const uploadBoundary = (messageId: MessageId) =>
  `avz_upload_${messageId.slice(1, -1).replace(NOT_BOUNDARY, "_")}`;

export const makeGmailProvider = Effect.gen(function* () {
  const config = yield* GmailConfig;
  const http = yield* HttpClient.HttpClient;
  const tokens = yield* MailTokens;
  const quota = yield* GmailQuota;

  const mailbox = (
    accountId: MailAccountId,
    priority: Priority
  ): ProviderMailbox => {
    const api = `${config.gmailApiUrl}${API_PATH}`;

    const send = (
      request: HttpClientRequest.HttpClientRequest,
      token: Redacted.Redacted<string>
    ) =>
      http
        .execute(HttpClientRequest.bearerToken(request, Redacted.value(token)))
        .pipe(
          Effect.mapError(
            () => new Transient({ reason: "gmail request failed" })
          )
        );

    const authorized = (request: HttpClientRequest.HttpClientRequest) =>
      Effect.gen(function* () {
        const first = yield* send(
          request,
          yield* tokens.accessToken(accountId)
        );
        if (first.status !== 401) {
          return first;
        }
        const retried = yield* send(
          request,
          yield* tokens.refreshAccessToken(accountId)
        );
        return retried.status === 401 ? yield* new AuthRevoked() : retried;
      });

    const readBody = (response: HttpClientResponse.HttpClientResponse) =>
      response.text.pipe(
        Effect.mapError(() => new Transient({ reason: "gmail body unread" }))
      );

    const callOnce = <A, I>(
      method: GmailMethod,
      request: HttpClientRequest.HttpClientRequest,
      schema: Schema.Schema<A, I>
    ) =>
      Effect.gen(function* () {
        const response = yield* authorized(request);
        const body = yield* readBody(response);
        if (response.status === 200) {
          return yield* decodeJson(schema, body);
        }
        return yield* failureFor(
          response.status,
          body,
          response.headers["retry-after"]
        );
      }).pipe(
        quota.charge(method, 1, priority),
        Effect.annotateLogs({ accountId, method })
      );

    const call = <A, I>(
      method: GmailMethod,
      request: HttpClientRequest.HttpClientRequest,
      schema: Schema.Schema<A, I>
    ) => callOnce(method, request, schema).pipe(Effect.retry(transientRetry));

    const batchGet = (ids: readonly string[], query: string) =>
      Effect.gen(function* () {
        const request = HttpClientRequest.post(
          `${config.gmailApiUrl}/batch/gmail/v1`
        ).pipe(
          HttpClientRequest.bodyText(
            encodeBatch(
              BATCH_BOUNDARY,
              ids.map((id) => `${API_PATH}/messages/${id}?${query}`)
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
        quota.charge("messages.get", ids.length, priority),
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
        quota.charge("messages.batchModify", 1, priority),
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
      const label = request.folder ? folderLabel(request.folder) : undefined;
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
        Effect.catchTag("NotFound", () =>
          Effect.fail(new Transient({ reason: "gmail list 404" }))
        ),
        Effect.withSpan("GmailProvider.listPage")
      );
    };

    const historyPage = (startHistoryId: bigint, pageToken?: string) =>
      call(
        "history.list",
        HttpClientRequest.get(`${api}/history`).pipe(
          HttpClientRequest.setUrlParams({
            startHistoryId: startHistoryId.toString(),
            ...(pageToken ? { pageToken } : {}),
          })
        ),
        HistoryList
      ).pipe(
        Effect.catchTag("NotFound", () => Effect.fail(new CursorExpired()))
      );

    const pullChanges = (cursor: SyncCursor) =>
      Effect.gen(function* () {
        const changes = emptyChangeSet();
        let page = yield* historyPage(cursor.historyId);
        const snapshot = page.historyId;
        foldHistory(changes, page.history);
        while (page.nextPageToken !== undefined) {
          page = yield* historyPage(cursor.historyId, page.nextPageToken);
          foldHistory(changes, page.history);
        }
        return {
          upserted: [...changes.upserted],
          deleted: [...changes.deleted],
          cursor: gmailCursor(snapshot),
        };
      }).pipe(Effect.withSpan("GmailProvider.pullChanges"));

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
      ).pipe(
        Effect.catchTag("NotFound", () =>
          Effect.fail(new Transient({ reason: `gmail ${path} 404` }))
        )
      );

    const sendRequest = (email: ResolvedEmail, raw: string) => {
      const threadId = email.threading?.providerThreadId;
      if (Buffer.byteLength(raw) <= UPLOAD_THRESHOLD_BYTES) {
        return HttpClientRequest.post(`${api}/messages/send`).pipe(
          HttpClientRequest.bodyUnsafeJson({
            raw: Buffer.from(raw).toString("base64url"),
            ...(threadId === undefined ? {} : { threadId }),
          })
        );
      }
      const boundary = uploadBoundary(email.messageId);
      return HttpClientRequest.post(
        `${config.gmailApiUrl}/upload${API_PATH}/messages/send`
      ).pipe(
        HttpClientRequest.setUrlParam("uploadType", "multipart"),
        HttpClientRequest.bodyText(
          uploadBody(boundary, raw, threadId),
          `multipart/related; boundary=${boundary}`
        )
      );
    };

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
        Effect.catchTag("NotFound", () =>
          Effect.fail(new Transient({ reason: "gmail list 404" }))
        ),
        Effect.withSpan("GmailProvider.findByMessageId"),
        Effect.annotateLogs({ messageId })
      );

    return {
      profile: () =>
        call(
          "users.getProfile",
          HttpClientRequest.get(`${api}/profile`),
          Profile
        ).pipe(
          Effect.map((profile) => ({
            email: profile.emailAddress,
            cursor: gmailCursor(profile.historyId),
          })),
          Effect.catchTag("NotFound", () =>
            Effect.fail(new Transient({ reason: "gmail profile 404" }))
          ),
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
        post(
          "users.watch",
          "/watch",
          { topicName: config.pubsubTopic },
          WatchResponse
        ).pipe(
          Effect.map((watch) => ({
            expiresAt: new Date(watch.expiration),
            cursor: gmailCursor(watch.historyId),
          })),
          Effect.withSpan("GmailProvider.ensureWatch")
        ),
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
          quota.charge("users.stop", 1, priority),
          Effect.retry(transientRetry),
          Effect.catchTag("NotFound", () => Effect.void),
          Effect.withSpan("GmailProvider.stopWatch")
        ),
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
          callOnce("messages.send", sendRequest(email, raw), Sent)
        ).pipe(
          Effect.catchTag("NotFound", () =>
            Effect.fail(new Transient({ reason: "gmail send 404" }))
          ),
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
          Effect.catchTag("NotFound", () =>
            Effect.fail(new Transient({ reason: "gmail sendAs 404" }))
          ),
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
