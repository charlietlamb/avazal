import { expect, test } from "bun:test";
import {
  type ThreadMessage,
  threadInteractions,
} from "../../src/domain/interaction";

const at = (hour: number) => new Date(Date.UTC(2026, 9, 1, hour));
const message = (
  id: string,
  hour: number,
  from: string,
  recipients: readonly string[]
): ThreadMessage => ({ id, threadId: "t1", at: at(hour), from, recipients });

const OWNER = ["olive@acme.test"];

test("a sent message is one EmailSent per recipient other than the user", () => {
  expect(
    threadInteractions(
      [
        message("m1", 1, "olive@acme.test", [
          "maya@fund.example",
          "olive@acme.test",
          "ben@fund.example",
        ]),
      ],
      OWNER
    )
  ).toEqual([
    {
      _tag: "EmailSent",
      at: at(1),
      address: "maya@fund.example",
      sourceId: "m1",
      threadId: "t1",
    },
    {
      _tag: "EmailSent",
      at: at(1),
      address: "ben@fund.example",
      sourceId: "m1",
      threadId: "t1",
    },
  ]);
});

test("an answer to the user's message records the reply latency once", () => {
  expect(
    threadInteractions(
      [
        message("m1", 1, "olive@acme.test", ["maya@fund.example"]),
        message("m2", 4, "maya@fund.example", ["olive@acme.test"]),
        message("m3", 6, "maya@fund.example", ["olive@acme.test"]),
      ],
      OWNER
    ).filter((interaction) => interaction._tag !== "EmailSent")
  ).toEqual([
    {
      _tag: "EmailReceived",
      at: at(4),
      address: "maya@fund.example",
      sourceId: "m2",
      threadId: "t1",
    },
    {
      _tag: "Replied",
      at: at(4),
      address: "maya@fund.example",
      sourceId: "m2",
      threadId: "t1",
      latencyMinutes: 180,
    },
    {
      _tag: "EmailReceived",
      at: at(6),
      address: "maya@fund.example",
      sourceId: "m3",
      threadId: "t1",
    },
  ]);
});

test("an unprompted inbound message is received, not a reply", () => {
  expect(
    threadInteractions(
      [message("m1", 1, "maya@fund.example", ["olive@acme.test"])],
      OWNER
    )
  ).toEqual([
    {
      _tag: "EmailReceived",
      at: at(1),
      address: "maya@fund.example",
      sourceId: "m1",
      threadId: "t1",
    },
  ]);
});
