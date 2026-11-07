import {
  type authorizedClient,
  decodeGoogleJson,
  isRetryableTransient,
  logGoogleFailure,
} from "@avazal/google-sync/services/google-api";
import type { Priority } from "@avazal/mail/ports/mail-provider";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { Transient } from "@avazal/schema/providers/errors";
import { transientBackoff } from "@avazal/schema/providers/retry";
import type { HttpClientRequest, HttpClientResponse } from "@effect/platform";
import { Effect, type Schema } from "effect";
import type { GmailConfigShape } from "../config";
import type { GmailMethod, GmailQuotaShape } from "./quota";
import { failureFor } from "./responses";

export const GMAIL_API_PATH = "/gmail/v1/users/me";

export const transientRetry = {
  schedule: transientBackoff(3),
  while: isRetryableTransient,
};

export const decodeJson = <A, I>(schema: Schema.Schema<A, I>, body: string) =>
  decodeGoogleJson(schema, body, "gmail response undecodable");

type GoogleClient = ReturnType<typeof authorizedClient<MailAccountId>>;

export const makeGmailTransport =
  (config: GmailConfigShape, client: GoogleClient, quota: GmailQuotaShape) =>
  (accountId: MailAccountId, priority: Priority) => {
    const authorized = (request: HttpClientRequest.HttpClientRequest) =>
      client(accountId, request);

    const readBody = (response: HttpClientResponse.HttpClientResponse) =>
      response.text.pipe(
        Effect.tapError(logGoogleFailure("gmail body unread")),
        Effect.mapError(() => new Transient({ reason: "gmail body unread" })),
        Effect.timeoutFail({
          duration: config.requestTimeout,
          onTimeout: () => new Transient({ reason: "gmail body timed out" }),
        })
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
        quota.charge(method, 1, priority, accountId),
        Effect.annotateLogs({ accountId, method })
      );

    const call = <A, I>(
      method: GmailMethod,
      request: HttpClientRequest.HttpClientRequest,
      schema: Schema.Schema<A, I>
    ) => callOnce(method, request, schema).pipe(Effect.retry(transientRetry));

    return { authorized, readBody, callOnce, call };
  };
