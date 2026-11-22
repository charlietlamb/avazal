import { describe, expect, test } from "bun:test";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { Effect } from "effect";
import type { ProviderMessageWithBody } from "../src/ports/mail-provider";
import {
  SandboxInbox,
  SandboxInboxLive,
} from "../src/services/providers/sandbox-inbox";

const mine = toMailAccountId("macc_mine");
const theirs = toMailAccountId("macc_theirs");

const message = (providerMessageId: string): ProviderMessageWithBody => ({
  providerMessageId,
  providerThreadId: `thr_${providerMessageId}`,
  from: "James Wu <james@cedarventures.com>",
  to: "charlie@avazal.test",
  cc: "",
  subject: "Metrics?",
  snippet: "Could you send the latest numbers?",
  labelIds: ["INBOX", "UNREAD"],
  internalDate: new Date(0),
  headers: {},
  body: { text: "Could you send the latest numbers?", html: undefined },
});

const run = <A>(effect: Effect.Effect<A, never, SandboxInbox>) =>
  Effect.runPromise(Effect.provide(effect, SandboxInboxLive));

describe("SandboxInbox", () => {
  test("pulls only what was delivered to the account after the cursor", async () => {
    const result = await run(
      Effect.gen(function* () {
        const inbox = yield* SandboxInbox;
        const first = yield* inbox.deliver(mine, message("a"));
        yield* inbox.deliver(theirs, message("b"));
        const second = yield* inbox.deliver(mine, message("c"));
        return {
          ordered: second > first,
          fromStart: yield* inbox.since(mine, 0n),
          afterFirst: yield* inbox.since(mine, first),
          latest: yield* inbox.latest,
          bodies: yield* inbox.messages(mine, ["c", "b"]),
        };
      })
    );

    expect(result.ordered).toBe(true);
    expect(result.fromStart).toEqual(["a", "c"]);
    expect(result.afterFirst).toEqual(["c"]);
    expect(
      result.bodies.map(({ providerMessageId }) => providerMessageId)
    ).toEqual(["c"]);
    expect(result.latest > 0n).toBe(true);
  });
});
