import { expect, test } from "bun:test";
import { askerAuth, heldBy, postedIn, turnBodyOf } from "./trigger-turn";

const requested = (name: string, input?: unknown) => ({
  type: "call.requested",
  data: { callId: "c1", capability: { kind: "tool", name }, input },
});

test("a trigger turn for the owner runs as their Slack identity", () => {
  const body = turnBodyOf({
    message: "Avazal is sending a message.",
    asker: { teamId: "T1", userId: "U1" },
  });
  expect(body?.asker).toEqual({ teamId: "T1", userId: "U1" });
  expect(askerAuth({ teamId: "T1", userId: "U1" })).toMatchObject({
    principalType: "user",
    principalId: "slack:T1:U1",
  });
});

test("a turn without an owner or with a malformed one runs anonymously", () => {
  expect(turnBodyOf({ message: "hi" })).toEqual({ message: "hi" });
  expect(turnBodyOf({ message: "hi", asker: { teamId: "T1" } })).toEqual({
    message: "hi",
  });
  expect(turnBodyOf({ asker: { teamId: "T1", userId: "U1" } })).toBeUndefined();
});

test("choosing not to reply is read back with its reason", () => {
  expect(heldBy(requested("no_reply", { reason: "not merged yet" }))).toBe(
    "not merged yet"
  );
  expect(heldBy(requested("no_reply"))).toBe("");
  expect(heldBy(requested("entities_get", { reason: "x" }))).toBeUndefined();
  expect(heldBy({ type: "usage.recorded", data: {} })).toBeUndefined();
});

test("posting in channels is read back with the channels named", () => {
  expect(
    postedIn(requested("post_in", { channels: ["#team", "#eng", 3] }))
  ).toEqual(["#team", "#eng"]);
  expect(postedIn(requested("post_in"))).toEqual([]);
  expect(postedIn(requested("no_reply", { channels: ["#team"] }))).toBe(
    undefined
  );
});
