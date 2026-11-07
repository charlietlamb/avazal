import { describe, expect, test } from "bun:test";
import { MailAccountId } from "@avazal/schema/mail/events";
import {
  HttpClient,
  type HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Duration, Effect, Redacted } from "effect";
import type { GmailConfigShape } from "../src/config";
import { revokeAccess } from "../src/revoke-access";

const ACCOUNT = MailAccountId.make("macc_revoke");
const CONFIG: GmailConfigShape = {
  gmailApiUrl: "https://gmail.test",
  pubsubTopic: "projects/test/topics/gmail",
  requestTimeout: Duration.seconds(5),
  revokeUrl: "https://oauth.test/revoke",
};
const TOKENS = {
  refreshToken: () => Effect.succeed(Redacted.make("refresh-secret")),
};

interface Sent {
  readonly body: string;
  readonly method: string;
  readonly url: string;
}

const bodyOf = (request: HttpClientRequest.HttpClientRequest) =>
  request.body._tag === "Uint8Array"
    ? new TextDecoder().decode(request.body.body)
    : "";

const revokeAnswering = (status: number) => {
  const sent: Sent[] = [];
  const http = HttpClient.make((request) =>
    Effect.sync(() => {
      sent.push({
        method: request.method,
        url: request.url,
        body: bodyOf(request),
      });
      return HttpClientResponse.fromWeb(
        request,
        new Response(null, { status })
      );
    })
  );
  const run = revokeAccess(
    http,
    CONFIG,
    TOKENS
  )(ACCOUNT).pipe(Effect.either, Effect.runPromise);
  return run.then((outcome) => ({ outcome: outcome._tag, sent }));
};

describe("revokeAccess", () => {
  test("posts the refresh token to the configured revoke endpoint", async () => {
    const { outcome, sent } = await revokeAnswering(200);
    expect(outcome).toBe("Right");
    expect(sent).toEqual([
      {
        method: "POST",
        url: "https://oauth.test/revoke",
        body: "token=refresh-secret",
      },
    ]);
  });

  test("a grant Google already dropped counts as revoked", async () => {
    const { outcome, sent } = await revokeAnswering(400);
    expect(outcome).toBe("Right");
    expect(sent.length).toBe(1);
  });

  test("a server error is retried, then reported", async () => {
    const { outcome, sent } = await revokeAnswering(503);
    expect(outcome).toBe("Left");
    expect(sent.length).toBe(4);
  });
});
