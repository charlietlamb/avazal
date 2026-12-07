import { describe, expect, test } from "bun:test";
import { ReadAgentMembers } from "@avazal/schema/desktop/slack/slack-channel-requests";
import { SlackNotDone } from "@avazal/schema/desktop/slack/slack-failure";
import { resultOf } from "@avazal/schema/desktop/slack/slack-request";
import { AlreadySent } from "@avazal/schema/mail/api/outbox";
import { Exit, Schema } from "effect";
import { toAppError } from "@/errors/app-error";
import { LedgerError } from "@/ledger/api/ledger-error";
import { AuthRequestError } from "@/lib/auth/auth-result";
import { askSlack } from "@/lib/desktop/ask-slack";
import { ApiError } from "@/lib/network/api";

const failed = (status: number, body: unknown = null, traceId?: string) =>
  new ApiError("/v1/mail/threads", status, body, traceId ?? null);

describe("toAppError", () => {
  test("decodes a tagged body and keeps the trace id header", () => {
    expect(
      toAppError(
        failed(
          409,
          { _tag: "ReconnectRequired", message: "Gmail needs reconnecting" },
          "trace-1"
        )
      )
    ).toEqual({
      _tag: "ReconnectRequired",
      message: "Gmail needs reconnecting",
      traceId: "trace-1",
    });
  });

  test("a refusal from the desktop Slack session keeps Slack's reason", async () => {
    const refusal = await askSlack(
      () => Promise.reject(new Error("bridge closed")),
      new ReadAgentMembers({ workspaceId: "chws_1" })
    ).catch((error: unknown) => error);
    expect(toAppError(refusal)).toEqual({
      _tag: "ChatRejected",
      message: "The desktop app couldn't reach Slack",
      traceId: null,
    });
  });

  test("decodes a chat rejection and keeps its reason", () => {
    expect(
      toAppError(
        failed(
          422,
          { _tag: "ChatRejected", reason: "Join this channel to do that" },
          "trace-2"
        )
      )
    ).toEqual({
      _tag: "ChatRejected",
      message: "Join this channel to do that",
      traceId: "trace-2",
    });
  });

  test("maps structured chat recovery without changing old generic rejections", () => {
    for (const [body, tag] of [
      [{ reconnect: true }, "ReconnectRequired"],
      [{ code: "not_visible" }, "Forbidden"],
      [{ reason: "Slack can no longer see this" }, "Forbidden"],
      [{ code: "rate_limited" }, "RateLimited"],
      [{ retryAfterSeconds: 60 }, "RateLimited"],
      [{}, "ChatRejected"],
    ] as const) {
      expect(
        toAppError(
          failed(422, {
            _tag: "ChatRejected",
            reason: "Slack refused",
            ...body,
          })
        )._tag
      ).toBe(tag);
    }
  });

  test("a desktop refusal names the Slack method that refused", async () => {
    const request = new ReadAgentMembers({ workspaceId: "chws_1" });
    const encode = Schema.encodeSync(Schema.exitSchema(resultOf(request)));
    for (const [reason, tag, message] of [
      [
        "invalid_arguments",
        "ChatRejected",
        "Slack said invalid_arguments to lists.records.archive",
      ],
      [
        "not_visible",
        "Forbidden",
        "Slack said not_visible to lists.records.archive",
      ],
    ] as const) {
      const error = await askSlack(
        () =>
          Promise.resolve(
            encode(
              Exit.fail(
                new SlackNotDone({ reason, method: "lists.records.archive" })
              )
            )
          ),
        request
      ).catch((cause: unknown) => cause);
      expect(toAppError(error)).toEqual({ _tag: tag, message, traceId: null });
    }
  });

  test("desktop auth and access refusals are distinct from transport unavailability", async () => {
    const request = new ReadAgentMembers({ workspaceId: "chws_1" });
    const encode = Schema.encodeSync(Schema.exitSchema(resultOf(request)));
    for (const [reason, tag] of [
      ["not_visible", "Forbidden"],
      ["not_in_channel", "Forbidden"],
      ["channel_not_found", "Forbidden"],
      ["no Slack session", "ReconnectRequired"],
      ["invalid_auth", "ReconnectRequired"],
      ["token_revoked", "ReconnectRequired"],
      ["the desktop app couldn't reach Slack", "ChatRejected"],
    ] as const) {
      const error = await askSlack(
        () => Promise.resolve(encode(Exit.fail(new SlackNotDone({ reason })))),
        request
      ).catch((cause: unknown) => cause);
      expect(toAppError(error)._tag).toBe(tag);
    }
  });

  test("decodes attachment rejections from a send", () => {
    expect(
      toAppError(
        failed(422, {
          _tag: "AttachmentsTooLarge",
          message: "Attachments are over the 25 MB limit",
          size: 30_000_000,
          limit: 26_214_400,
        })
      )
    ).toEqual({
      _tag: "AttachmentsTooLarge",
      message: "Attachments are over the 25 MB limit",
      traceId: null,
    });
    expect(
      toAppError(
        failed(422, {
          _tag: "InvalidAttachment",
          message: "An attachment is missing or did not finish uploading",
          filename: "deck.pdf",
        })
      )._tag
    ).toBe("InvalidAttachment");
  });

  test("decodes a send that already left the outbox", () => {
    expect(
      toAppError(
        failed(409, {
          _tag: "AlreadySent",
          message: "This email already left the outbox",
          status: "sent",
        })
      )
    ).toEqual({
      _tag: "AlreadySent",
      message: "This email already left the outbox",
      traceId: null,
    });
  });

  test("decodes a send time the server refused", () => {
    expect(
      toAppError(
        failed(422, {
          _tag: "InvalidSendTime",
          message: "Pick a time in the next year",
          reason: "past",
        })
      )
    ).toEqual({
      _tag: "InvalidSendTime",
      message: "Pick a time in the next year",
      traceId: null,
    });
  });

  test("decodes a From address the server refused", () => {
    expect(
      toAppError(
        failed(422, {
          _tag: "InvalidSender",
          message: "That From address is not one of your Gmail aliases",
          email: "pending@acme.test",
        })
      )
    ).toEqual({
      _tag: "InvalidSender",
      message: "That From address is not one of your Gmail aliases",
      traceId: null,
    });
  });

  test("keeps the fields a tag carries", () => {
    expect(
      toAppError(failed(429, { _tag: "RateLimited", retryAfterSeconds: 30 }))
    ).toEqual({
      _tag: "RateLimited",
      message: null,
      traceId: null,
      retryAfterSeconds: 30,
    });
  });

  test("falls back to the body trace id when the header is missing", () => {
    expect(
      toAppError(failed(500, { _tag: "ServerError", traceId: "trace-2" }))
    ).toEqual({ _tag: "ServerError", message: null, traceId: "trace-2" });
  });

  test("maps empty bodies by status", () => {
    expect(
      [401, 403, 404, 400, 409, 429, 500, 502, 418].map(
        (status) => toAppError(failed(status))._tag
      )
    ).toEqual([
      "Unauthorized",
      "Forbidden",
      "NotFound",
      "BadRequest",
      "Conflict",
      "RateLimited",
      "ServerError",
      "ServerUnreachable",
      "Unknown",
    ]);
  });

  test("keeps an unknown tag and its server message", () => {
    expect(
      toAppError(
        failed(422, { _tag: "SendRejected", message: "Gmail said no" })
      )
    ).toEqual({
      _tag: "Unknown",
      message: "Gmail said no",
      traceId: null,
      serverTag: "SendRejected",
    });
  });

  test("trusts the status over an unrecognised tag for auth failures", () => {
    expect(toAppError(failed(401, { _tag: "Unauthorized" }))._tag).toBe(
      "Unauthorized"
    );
    expect(toAppError(failed(404, { _tag: "NoSuchThread" }))._tag).toBe(
      "NotFound"
    );
  });

  test("reads an Effect decode error as a bad request", () => {
    expect(
      toAppError(
        failed(400, { _tag: "HttpApiDecodeError", message: "Expected string" })
      )
    ).toEqual({
      _tag: "BadRequest",
      message: "Expected string",
      traceId: null,
    });
  });

  test("reads a failed fetch as a network error", () => {
    expect(toAppError(new TypeError("Failed to fetch"))).toEqual({
      _tag: "Network",
      message: "Failed to fetch",
      traceId: null,
    });
  });

  test("reads a timed-out read as a network error", () => {
    expect(
      toAppError(new DOMException("signal timed out", "TimeoutError"))
    ).toEqual({
      _tag: "Network",
      message: "signal timed out",
      traceId: null,
    });
  });

  test("reads any other thrown value as unknown", () => {
    expect(toAppError(new TypeError("x is not a function"))).toEqual({
      _tag: "Unknown",
      message: "x is not a function",
      traceId: null,
      serverTag: null,
    });
  });

  test("maps auth failures by status", () => {
    expect(toAppError(new AuthRequestError("Session expired", 401))).toEqual({
      _tag: "Unauthorized",
      message: "Session expired",
      traceId: null,
    });
  });

  test("reads a Ledger failure by its status and body", () => {
    expect(
      toAppError(
        new LedgerError("events.get", 400, {
          _tag: "HttpApiDecodeError",
          message: "Expected evt_",
        })
      )._tag
    ).toBe("BadRequest");
    expect(toAppError(new LedgerError("events.get", 404))._tag).toBe(
      "NotFound"
    );
    expect(
      toAppError(new LedgerError("inbox.list", 401, { _tag: "KeyRequired" }))
        ._tag
    ).toBe("Unauthorized");
    expect(toAppError(new LedgerError("work.get", 502))._tag).toBe(
      "ServerUnreachable"
    );
  });

  test("decodes a tagged error that was already thrown as a class", () => {
    expect(toAppError(new AlreadySent({ status: "sent" }))._tag).toBe(
      "AlreadySent"
    );
  });
});
