import { Effect } from "effect";
import { makeFetch } from "../src/app";
import { apiClient } from "./api-client";

const API = "http://127.0.0.1:3003";
const WEB = "http://localhost:3005";

export const signedIn = Effect.gen(function* () {
  const fetch = yield* makeFetch;
  const cookie = yield* Effect.promise(async () => {
    const response = await fetch(
      new Request(`${API}/api/dev/sign-in`, {
        method: "POST",
        headers: { origin: WEB },
      })
    );
    return (response.headers.getSetCookie()[0] ?? "").split(";")[0] ?? "";
  });
  return yield* apiClient({ jar: { header: () => cookie } });
});

export type Call = Effect.Effect.Success<typeof signedIn>;

export const mailComposeDraft = (call: Call, subject: string) =>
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

export const sendCompose = (call: Call, id: string, sendAt?: string) =>
  call(`/v1/mail/compose/${id}/send`, {
    method: "POST",
    body: JSON.stringify(sendAt === undefined ? {} : { sendAt }),
  });

export const cancel = (call: Call, outboxId: string) =>
  call(`/v1/mail/outbox/${outboxId}/cancel`, { method: "POST" });
