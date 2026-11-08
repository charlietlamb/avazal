import { browserSession, devSignIn } from "@avazal/testing/auth-session";
import { Effect } from "effect";
import { makeFetch } from "../../src/app";
import { type ApiCall, apiClient } from "../api-client";
import { API_ORIGIN, WEB_URL } from "../worker/worker-harness";

export const signedIn = Effect.gen(function* () {
  const fetch = yield* makeFetch;
  const session = browserSession(fetch, API_ORIGIN, WEB_URL);
  yield* devSignIn(session);
  return yield* apiClient(session);
});

export const mailComposeDraft = (call: ApiCall, subject: string) =>
  Effect.map(
    call("/v1/mail/compose", {
      method: "POST",
      body: JSON.stringify({
        to: ["Ada Lovelace <ada@example.com>"],
        cc: [],
        bcc: [],
        subject,
        body: `${subject} body.`,
      }),
    }),
    (response) => response.body.id as string
  );

export const sendCompose = (call: ApiCall, id: string, sendAt?: string) =>
  call(`/v1/mail/compose/${id}/send`, {
    method: "POST",
    body: JSON.stringify(sendAt === undefined ? {} : { sendAt }),
  });

export const cancel = (call: ApiCall, outboxId: string) =>
  call(`/v1/mail/outbox/${outboxId}/cancel`, { method: "POST" });
