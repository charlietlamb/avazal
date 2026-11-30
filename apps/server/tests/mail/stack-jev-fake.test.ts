import { describe, expect, test } from "bun:test";
import { classifyFacts } from "@avazal/ai/services/classification/classify-facts";
import {
  JEV_TIMEOUT,
  JEV_URL,
  Jev,
  makeJev,
} from "@avazal/ai/services/jev/jev";
import { HttpClient, HttpClientResponse } from "@effect/platform";
import { Effect, Layer, Redacted, Schedule } from "effect";
import { stackJevReply } from "../../scripts/e2e/stack-jev-fake";

const stackJev = HttpClient.make((request) =>
  Effect.sync(() =>
    HttpClientResponse.fromWeb(
      request,
      Response.json(
        stackJevReply(
          JSON.parse(
            request.body._tag === "Uint8Array"
              ? new TextDecoder().decode(request.body.body)
              : "{}"
          )
        )
      )
    )
  )
);

const StackJev = Layer.effect(
  Jev,
  makeJev({
    apiKey: Redacted.make("e2e"),
    model: "e2e",
    retrySchedule: Schedule.stop,
    timeout: JEV_TIMEOUT,
    url: JEV_URL,
  })
).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, stackJev)));

const ask: Parameters<typeof classifyFacts>[0] = {
  messageId: "mmsg_planning",
  owner: { email: "olive@northwind.example", name: "Olive" },
  ownerAliases: [],
  from: { email: "maya@harborlight.example", name: "Maya Chen" },
  to: [{ email: "olive@northwind.example", name: "Olive" }],
  cc: [],
  subject: "Planning sync",
  snippet: "Can we meet on Thursday?",
  body: "Can we meet on Thursday? The afternoon works for me.",
  headers: {},
  gmailLabels: ["INBOX", "UNREAD"],
  relationship: {
    isKnownContact: false,
    senderReplyCount: 0,
    userStartedThread: false,
  },
  thread: { ownerSentLast: false, earlier: [] },
};

describe("stack Jev fake", () => {
  test("answers every classify question, so a question from a person needs a reply", async () => {
    const outcome = await Effect.runPromise(
      classifyFacts(ask).pipe(Effect.provide(StackJev))
    );

    expect(outcome.classification.tab).toBe("needs_reply");
    expect(outcome.classification.source).toBe("jev");
    expect(outcome.decision?.answers.message_type.choice).toBe("other");
  });
});
