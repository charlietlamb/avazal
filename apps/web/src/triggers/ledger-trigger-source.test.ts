import { describe, expect, test } from "bun:test";
import { LedgerSlackWhen } from "@avazal/ledger/schema/trigger";
import { Schema } from "effect";
import { viewChannelIdOf } from "./ledger-channels";
import { slackSourceOf, viewSourceOf } from "./ledger-trigger-source";
import { NEW_SOURCE, withPicks } from "./when-values";

const decode = Schema.decodeUnknownSync(LedgerSlackWhen);

describe("Ledger Slack source conversion", () => {
  test("round-trips Any channel as empty conditions", () => {
    const message = NEW_SOURCE.Message;
    const wire = decode(slackSourceOf(message));

    expect(wire.conditions).toEqual([]);
    expect(viewSourceOf(wire)).toEqual(message);
  });

  test("keeps selected channels in the legacy Is tuple", () => {
    const ids = ["C0SHIPPED", "G0SUPPORT"] as const;
    const message = withPicks(
      NEW_SOURCE.Message,
      "where",
      ids.map(viewChannelIdOf)
    );
    const wire = decode(slackSourceOf(message));

    expect(wire.conditions).toEqual([
      { fieldId: "where", op: { _tag: "Is", values: ids } },
    ]);
    expect(viewSourceOf(wire)).toEqual(message);
  });
});
