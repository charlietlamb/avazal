import { describe, expect, test } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { type Duration, Effect, Fiber, Option, Ref, TestClock } from "effect";
import {
  SlackApiError,
  SlackUnreachable,
} from "../../src/sources/slack/api/slack-api";
import { sendFailureOf } from "../../src/sources/slack/api/slack-bot-sender";
import { deliver } from "../../src/triggers/delivery";
import { fireText } from "../../src/triggers/fire-text";
import {
  refused,
  SendFailed,
  type Sent,
} from "../../src/triggers/slack-sender";

const SENT: Sent = { channel: "DU1", ts: "1.000100" };
const busy = new SendFailed({
  reason: "slack:service_unavailable",
  retryable: true,
  maybeSent: false,
});
const lost = new SendFailed({
  reason: "slack_unreachable",
  retryable: true,
  maybeSent: true,
});

const scripted = (failures: readonly SendFailed[]) =>
  Effect.map(Ref.make(0), (calls) => ({
    calls,
    send: Effect.flatMap(
      Ref.getAndUpdate(calls, (n) => n + 1),
      (n) => {
        const failure = failures[n];
        return failure === undefined
          ? Effect.succeed(SENT)
          : Effect.fail(failure);
      }
    ),
  }));

const settle = (
  failures: readonly SendFailed[],
  waited: Duration.DurationInput = "1 minute"
) =>
  Effect.gen(function* () {
    const { calls, send } = yield* scripted(failures);
    const fiber = yield* Effect.fork(deliver(send, 4, "1 second"));
    yield* TestClock.adjust(waited);
    return {
      settled: yield* Fiber.poll(fiber),
      calls: yield* Ref.get(calls),
    };
  });

const settled = (failures: readonly SendFailed[]) =>
  Effect.map(settle(failures), ({ settled: done, calls }) => ({
    settlement: Option.map(done, (exit) =>
      exit._tag === "Success" ? exit.value : undefined
    ),
    calls,
  }));

describe("deliver", () => {
  it.effect("sends on the first try", () =>
    Effect.map(settled([]), (found) =>
      expect(found).toEqual({
        settlement: Option.some({ outcome: "sent", delivery: SENT }),
        calls: 1,
      })
    )
  );

  it.effect("retries a transient failure, then sends", () =>
    Effect.map(settled([busy, busy]), (found) =>
      expect(found).toEqual({
        settlement: Option.some({ outcome: "sent", delivery: SENT }),
        calls: 3,
      })
    )
  );

  it.effect("waits out the backoff before retrying", () =>
    Effect.map(settle([busy, busy], "1 second"), ({ settled: done, calls }) => {
      expect(Option.isNone(done)).toBe(true);
      expect(calls).toBe(2);
    })
  );

  it.effect("ends not_sent with the reason once retries run out", () =>
    Effect.map(settled([busy, busy, busy, busy, busy, busy]), (found) =>
      expect(found).toEqual({
        settlement: Option.some({
          outcome: "not_sent",
          reason: "slack:service_unavailable",
          retryable: true,
        }),
        calls: 5,
      })
    )
  );

  it.effect(
    "ends unknown without resending when Slack may have taken the message",
    () =>
      Effect.map(settled([lost, lost, lost, lost, lost]), (found) =>
        expect(found).toEqual({
          settlement: Option.some({
            outcome: "unknown",
            reason: "slack_unreachable",
          }),
          calls: 1,
        })
      )
  );

  it.effect("does not retry a definite refusal", () =>
    Effect.map(settled([refused("no_slack_connection")]), (found) =>
      expect(found).toEqual({
        settlement: Option.some({
          outcome: "not_sent",
          reason: "no_slack_connection",
          retryable: false,
        }),
        calls: 1,
      })
    )
  );
});

describe("sendFailureOf", () => {
  const api = (code: string) =>
    new SlackApiError({ method: "chat.postMessage", code });

  test.each([
    [api("ratelimited"), "slack:ratelimited", true, false],
    [api("service_unavailable"), "slack:service_unavailable", true, false],
    [api("internal_error"), "slack:internal_error", true, true],
    [api("messages_tab_disabled"), "slack:messages_tab_disabled", false, false],
    [api("user_not_found"), "slack:user_not_found", false, false],
    [api("invalid_auth"), "slack_reinstall_needed", false, false],
    [api("token_revoked"), "slack_reinstall_needed", false, false],
    [api("missing_scope"), "slack_reinstall_needed", false, false],
    [
      new SlackUnreachable({ method: "chat.postMessage" }),
      "slack_unreachable",
      true,
      true,
    ],
  ] as const)("%o → %s", (failure, reason, retryable, maybeSent) =>
    expect(sendFailureOf(failure)).toMatchObject({
      reason,
      retryable,
      maybeSent,
    }));
});

describe("fireText", () => {
  const base = {
    cause: "deployments.production",
    link: {
      url: "https://www.avazal.com/chains/wrk_1",
      label: "Open the chain",
    },
    note: "Update the customer it's fixed.",
    toOwner: true,
  };

  test.each([
    [
      "one ticket with its repo",
      {
        ...base,
        repo: "acme/app",
        tickets: [{ key: "ENG-412", title: "Login loops on SSO" }],
      },
      [
        "*ENG-412* Login loops on SSO is live in production.",
        "> Update the customer it's fixed.",
        "acme/app · <https://www.avazal.com/chains/wrk_1|Open the chain>",
      ],
    ],
    [
      "a line per ticket, untitled ones by key",
      {
        ...base,
        tickets: [
          { key: "ENG-1", title: "ENG-1" },
          { key: "ENG-2", title: "Two" },
        ],
      },
      [
        "*ENG-1* is live in production.",
        "*ENG-2* Two is live in production.",
        "> Update the customer it's fixed.",
        "<https://www.avazal.com/chains/wrk_1|Open the chain>",
      ],
    ],
    [
      "no tickets, a multi-line note, escaped",
      {
        ...base,
        cause: "deployments.preview",
        note: "Tell <them>\n\n& close it",
        tickets: [],
      },
      [
        "Your chain is live in preview.",
        "> Tell &lt;them&gt;",
        "> &amp; close it",
        "<https://www.avazal.com/chains/wrk_1|Open the chain>",
      ],
    ],
    [
      "a channel post links the channels its note mentions",
      {
        ...base,
        note: "Tell #team & #eng it's out",
        refs: [
          { kind: "channel", id: "C1", label: "team", start: 5, end: 10 },
          { kind: "channel", id: "C2", label: "eng", start: 13, end: 17 },
        ],
        tickets: [],
        toOwner: false,
      },
      [
        "A chain is live in production.",
        "> Tell <#C1> &amp; <#C2> it's out",
        "<https://www.avazal.com/chains/wrk_1|Open the chain>",
      ],
    ],
  ] as const)("%s", (_, facts, lines) =>
    expect(fireText(facts).split("\n")).toEqual([...lines]));
});
