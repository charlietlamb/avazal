import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { historyChanges } from "../../../src/mapping/history/from-history";
import { importedHistory } from "../../../src/mapping/history/imported-history";
import { SlackMessage } from "../../../src/schemas/messages/message";

const channel = ExternalId.make("C01");

const raw = (ts: string, fields: Record<string, unknown> = {}) => ({
  type: "message",
  ts,
  text: `message ${ts}`,
  ...fields,
});

describe("imported Slack history", () => {
  test("decodes readable messages with their author and times", () => {
    const history = importedHistory(channel, [
      raw("1700000000.400000", { user: "U1" }),
      raw("1700000000.500000", { edited: { ts: "1700000001.000000" } }),
      raw("1700000000.600000", { edited: { ts: "soon" } }),
      raw("soon"),
      raw(""),
      { ts: 42 },
    ]);
    expect(history.messages).toEqual([
      {
        id: ExternalId.make("1700000000.400000"),
        authorId: "U1",
        sentMillis: 1_700_000_000_400,
        editedMillis: undefined,
      },
      {
        id: ExternalId.make("1700000000.500000"),
        authorId: undefined,
        sentMillis: 1_700_000_000_500,
        editedMillis: 1_700_000_001_000,
      },
      {
        id: ExternalId.make("1700000000.600000"),
        authorId: undefined,
        sentMillis: 1_700_000_000_600,
        editedMillis: Number.NaN,
      },
    ]);
  });

  test("orders ids by Slack ts down to the microsecond", () => {
    const { compare } = importedHistory(channel, []);
    expect([
      Math.sign(
        compare(
          ExternalId.make("1700000000.000101"),
          ExternalId.make("1700000000.000102")
        )
      ),
      Math.sign(
        compare(
          ExternalId.make("1699999999.999999"),
          ExternalId.make("1700000000")
        )
      ),
      compare(
        ExternalId.make("1700000000.5"),
        ExternalId.make("1700000000.500000")
      ),
    ]).toEqual([-1, -1, 0]);
  });

  test("builds the history changes for the chosen messages", () => {
    const messages = [
      raw("1700000000.100000", { user: "U1" }),
      raw("1700000000.200000", { user: "U2" }),
      raw("1700000000.300000", { user: "U1" }),
    ];
    const history = importedHistory(channel, messages);
    const decoded = messages.map((message) =>
      Schema.decodeUnknownSync(SlackMessage)(message)
    );
    const everyOther = (_: unknown, index: number) => index % 2 === 0;
    expect(history.changes(history.messages.filter(everyOther))).toEqual(
      historyChanges(channel, decoded.filter(everyOther))
    );
    expect(history.changes(history.messages)).toEqual(
      historyChanges(channel, decoded)
    );
  });
});
