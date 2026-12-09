import { describe, expect, test } from "bun:test";
import { LedgerTriggerDraft } from "@avazal/ledger/schema/trigger";
import { Schema } from "effect";
import { viewChannelIdOf } from "./ledger-channels";
import {
  encodeDraft,
  requireLedgerDraft,
  viewDraft,
} from "./ledger-trigger-view";

const decode = Schema.decodeUnknownSync(LedgerTriggerDraft);

describe("Ledger trigger draft round trip", () => {
  test("keeps the saved condition and Slack scope when editing only the note", () => {
    const raw = {
      name: "Support replies",
      scope: "personal",
      prompt: "Send me the reply",
      condition: "Only when a customer is blocked",
      routes: [{ _tag: "Me" }],
      when: {
        sources: [
          {
            _tag: "Message",
            events: { _tag: "Only", values: ["reply"] },
            conditions: [
              { fieldId: "where", op: { _tag: "Is", values: ["C123ABC"] } },
            ],
            bots: true,
          },
        ],
      },
    } as const;
    const view = viewDraft(decode(raw));
    const source = view.when.sources[0];
    expect(source._tag === "Message" && source.conditions).toEqual([
      {
        fieldId: "where",
        op: { _tag: "Is", values: [viewChannelIdOf("C123ABC")] },
      },
    ]);
    const prompt = "Send me the reply and the channel name";
    expect(encodeDraft(requireLedgerDraft({ ...view, prompt }))).toEqual({
      ...raw,
      prompt,
    });
  });
});
