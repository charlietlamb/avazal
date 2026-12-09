import { expect } from "bun:test";
import { UNAVAILABLE_REPLY } from "@avazal/ledger/agent/agent-host";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ANSWERED_PRIVATELY } from "../src/agent/slack-agent-live";
import { Harness } from "./support/harness";
import {
  ASKER,
  directMessage,
  installSlack,
  mention,
  postedTo,
  serveLedger,
  slackCalls,
  useAgent,
  waitFor,
} from "./support/slack-agent";

useAgent(`${import.meta.dir}/../.output/server/index.mjs`);

const replyIn = (channel: string, from = 0) =>
  waitFor(() => {
    const text = postedTo(channel, from);
    return text?.startsWith("You asked in") ? undefined : text;
  }, 180).pipe(Effect.map((text) => text ?? ""));

it.live(Harness, 600_000)("the Ledger agent on a real model", (it) => {
  it.effect(
    "answers a connected member's DM and mention privately, and refuses a stranger",
    () =>
      Effect.gen(function* () {
        yield* installSlack;
        const ledger = yield* serveLedger;

        const asked = yield* directMessage(
          ledger,
          ASKER,
          "What needs me right now?"
        );
        expect(asked.status).toBe(202);
        const member = yield* replyIn(`D${ASKER}`);

        const before = slackCalls.length;
        yield* mention(ledger, ASKER, "What did we decide this week?");
        const privately = yield* replyIn(`D${ASKER}`, before);

        yield* directMessage(ledger, "USTRANGER", "What needs me right now?");
        const stranger = yield* replyIn("DUSTRANGER");
        console.log({
          member,
          privately,
          stranger,
          slack: slackCalls.map(({ method }) => method),
        });

        expect(member).not.toBe("");
        expect(member).not.toContain("couldn't recover");
        expect(privately).not.toBe("");
        expect(
          slackCalls.some(
            ({ method, body }) =>
              method === "chat.postEphemeral" &&
              body.text === ANSWERED_PRIVATELY
          )
        ).toBe(true);
        expect(postedTo("CPUBLIC")).toBeUndefined();
        expect(stranger).not.toBe(UNAVAILABLE_REPLY);
        expect(stranger).toContain("<https://www.avazal.com|");
      }).pipe(Effect.scoped)
  );
});
