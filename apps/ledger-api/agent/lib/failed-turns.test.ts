import { expect, test } from "bun:test";
import { UNAVAILABLE_REPLY } from "@avazal/ledger/agent/agent-host";
import { failedTurnReplies } from "./failed-turns";

const error = {
  code: "StepFailed",
  message: 'Step "turnStep" failed after 4 attempts: ledger tool timed out',
  id: "err_01M9BV2CJN",
};

type Handler = (
  event: unknown,
  context: unknown,
  next: (event?: unknown) => Promise<void>
) => Promise<void>;

const render = async (
  type: "turn.settled" | "session.ended",
  outcome: string
) => {
  const posted: string[] = [];
  const forwarded: unknown[] = [];
  const event = { type, data: { outcome, error } };
  const handler = failedTurnReplies[type] as unknown as Handler;
  await handler(
    event,
    { channel: { thread: { post: (text: string) => posted.push(text) } } },
    (given = event) => {
      forwarded.push(given);
      return Promise.resolve();
    }
  );
  return { posted, forwarded };
};

test("a failed turn replies in the bot's voice, never with the raw error", async () => {
  const { posted, forwarded } = await render("turn.settled", "failed");
  expect(posted).toEqual([UNAVAILABLE_REPLY]);
  expect(forwarded).toEqual([]);
});

test("a failed session hands eve no error text or id to show", async () => {
  const { forwarded } = await render("session.ended", "failed");
  expect(forwarded).toEqual([
    { type: "session.ended", data: { outcome: "failed", error: undefined } },
  ]);
});

test("a finished turn goes on to eve's default", async () => {
  const { posted, forwarded } = await render("turn.settled", "completed");
  expect(posted).toEqual([]);
  expect(forwarded).toHaveLength(1);
});
