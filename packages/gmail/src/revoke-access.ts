import type { MailTokensShape } from "@avazal/mail/services/mailboxes/mail-tokens";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { Transient } from "@avazal/schema/providers/errors";
import { transientBackoff } from "@avazal/schema/providers/retry";
import { type HttpClient, HttpClientRequest } from "@effect/platform";
import { Effect, Redacted } from "effect";
import type { GmailConfigShape } from "./config";

/* Google answers 400 invalid_token for a grant that is already gone. */
const REVOKED_STATUSES = new Set([200, 400]);

export const revokeAccess =
  (
    http: HttpClient.HttpClient,
    config: GmailConfigShape,
    tokens: Pick<MailTokensShape, "refreshToken">
  ) =>
  (accountId: MailAccountId) =>
    tokens.refreshToken(accountId).pipe(
      Effect.flatMap((token) =>
        http
          .execute(
            HttpClientRequest.post(config.revokeUrl).pipe(
              HttpClientRequest.bodyUrlParams({ token: Redacted.value(token) })
            )
          )
          .pipe(
            Effect.mapError(
              () => new Transient({ reason: "google revoke failed" })
            ),
            Effect.timeoutFail({
              duration: config.requestTimeout,
              onTimeout: () =>
                new Transient({ reason: "google revoke timed out" }),
            })
          )
      ),
      Effect.flatMap((response) =>
        REVOKED_STATUSES.has(response.status)
          ? Effect.void
          : Effect.fail(
              new Transient({
                reason: `google revoke responded ${response.status}`,
              })
            )
      ),
      Effect.retry({
        schedule: transientBackoff(3),
        while: (error) => error._tag === "Transient",
      }),
      Effect.withSpan("GmailProvider.revokeAccess"),
      Effect.annotateLogs({ accountId })
    );
