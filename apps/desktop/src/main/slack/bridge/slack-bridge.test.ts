import { expect, test } from "bun:test";
import { SlackNotDone } from "@avazal/schema/desktop/slack/slack-failure";
import { ReadTimeZone } from "@avazal/schema/desktop/slack/slack-personal-requests";
import { resultOf } from "@avazal/schema/desktop/slack/slack-request";
import { Effect, Exit, Schema } from "effect";
import { serializeOutcome } from "./slack-bridge";

const request = new ReadTimeZone({ workspaceId: "workspace" });

test("preserves the Slack result wire format for success and failure", async () => {
  const success = Exit.succeed({ automatic: false, timeZone: "UTC" });
  const failure = Exit.fail(new SlackNotDone({ reason: "no Slack session" }));
  const decode = Schema.decodeUnknownSync(Schema.exitSchema(resultOf(request)));

  for (const outcome of [success, failure]) {
    const encoded = await Effect.runPromise(serializeOutcome(request, outcome));
    const legacy = await Effect.runPromise(
      Schema.serializeExit(request, outcome)
    );
    expect(encoded).toEqual(legacy);
    expect(decode(structuredClone(encoded))).toEqual(outcome);
  }
});
