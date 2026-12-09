import { expect, test } from "bun:test";
import { LedgerTriggerDraft } from "@avazal/ledger/schema/trigger";
import { Schema } from "effect";
import { Window } from "happy-dom";
import { readPrompt, refElement } from "@/prompt/prompt-dom";
import { viewChannelIdOf } from "@/triggers/ledger-channels";
import {
  encodeDraft,
  requireLedgerDraft,
  viewDraft,
} from "@/triggers/ledger-trigger-view";
import { ledgerTriggers } from "@/triggers/ledger-triggers";
import { NO_WHEN } from "@/triggers/when-values";

const decode = Schema.decodeUnknownSync(LedgerTriggerDraft);

test("a channel chip in the note keeps its channel when the When picks another channel", () => {
  const document = new Window().document as unknown as Document;
  const root = document.createElement("div");
  root.append(
    "send a message to ",
    refElement(document, {
      kind: "channel",
      id: viewChannelIdOf("C0TEAM"),
      label: "team",
    }),
    " and let us know"
  );
  const prompt = readPrompt(root);
  const draft = ledgerTriggers.draftOf({
    name: "Infra swap",
    prompt,
    routes: [{ _tag: "Me" }],
    scope: "personal",
    when: {
      ...NO_WHEN,
      sources: [
        {
          _tag: "Message",
          events: { _tag: "Any" },
          conditions: [
            {
              fieldId: "where",
              op: { _tag: "Is", values: [viewChannelIdOf("C0SHIPPED")] },
            },
          ],
        },
      ],
    },
  } as never);
  const saved = decode(encodeDraft(requireLedgerDraft(draft as never)));
  expect(saved.refs).toEqual([
    { kind: "channel", id: "C0TEAM", label: "team", start: 18, end: 23 },
  ]);
  expect(saved.when.sources[0]).toMatchObject({
    conditions: [{ op: { values: ["C0SHIPPED"] } }],
  });
  expect(viewDraft(saved).refs).toEqual([
    {
      kind: "channel",
      id: viewChannelIdOf("C0TEAM"),
      label: "team",
      start: 18,
      end: 23,
    },
  ]);
});
