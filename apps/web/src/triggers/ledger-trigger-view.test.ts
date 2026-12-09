import { describe, expect, test } from "bun:test";
import {
  GMAIL_RESULT,
  LedgerTriggerDraft,
} from "@avazal/ledger/schema/trigger";
import { Schema } from "effect";
import { ledgerTriggers } from "@/triggers/ledger-triggers";
import { runEntry } from "@/triggers/trigger-runs";
import { viewChannelIdOf } from "./ledger-channels";
import { decodeRun } from "./ledger-run-source";
import {
  encodeDraft,
  requireLedgerDraft,
  runView,
  viewDraft,
} from "./ledger-trigger-view";

const decode = Schema.decodeUnknownSync(LedgerTriggerDraft);

describe("Ledger trigger draft round trip", () => {
  test("decodes a legacy Gmail rule and saves an edited note as a private DM", () => {
    const draft = {
      name: "My inbox",
      scope: "personal",
      prompt: GMAIL_RESULT,
      routes: [{ _tag: "InAvazal" }],
      when: { sources: [{ _tag: "GmailReceived", mailboxId: "mailbox-1" }] },
    } as const;
    const view = viewDraft(decode(draft));
    expect(view).toMatchObject({
      prompt: GMAIL_RESULT,
      routes: [{ _tag: "InAvazal" }],
    });
    expect(encodeDraft(requireLedgerDraft(view))).toEqual(draft);
    const edited = {
      ...view,
      name: "Renamed inbox",
      prompt: "Tell me I have new mail",
    };
    expect(encodeDraft(requireLedgerDraft(edited))).toEqual({
      ...draft,
      name: "Renamed inbox",
      prompt: edited.prompt,
      routes: [{ _tag: "Me" }],
    });
  });

  test("keeps a plain #channel in the note as typed text with no channel ref", () => {
    const prompt = "send a message to #team and let us know";
    const view = viewDraft(
      decode({
        name: "Infra swap",
        scope: "personal",
        prompt,
        routes: [{ _tag: "Me" }],
        when: {
          sources: [
            {
              _tag: "Message",
              events: { _tag: "Any" },
              conditions: [
                { fieldId: "where", op: { _tag: "Is", values: ["C0SHIPPED"] } },
              ],
            },
          ],
        },
      })
    );
    expect(view.prompt).toBe(prompt);
    expect(view.refs).toBeUndefined();
    expect(encodeDraft(requireLedgerDraft(view)).refs).toBeUndefined();
  });

  test("keeps messaging the owner when the note mentions a channel", () => {
    const prompt = "tell me what changed since the last one in #shipped";
    const view = viewDraft(
      decode({
        name: "Lab retest",
        scope: "personal",
        prompt,
        refs: [
          {
            kind: "channel",
            id: "C0SHIPPED",
            label: "shipped",
            start: prompt.indexOf("#"),
            end: prompt.length,
          },
        ],
        routes: [{ _tag: "Me" }],
        when: {
          sources: [
            {
              _tag: "Message",
              events: { _tag: "Any" },
              conditions: [
                { fieldId: "where", op: { _tag: "Is", values: ["C0SHIPPED"] } },
              ],
            },
          ],
        },
      })
    );
    expect(view.routes).toEqual([{ _tag: "Me" }]);
  });

  test("displays a generic recorded Gmail run without a source link or Slack delivery", () => {
    const run = runView(
      decodeRun({
        id: "fir_gmail000000000000000000000",
        triggerId: "trg_gmail000000000000000000000",
        chain: null,
        eventLabel: "Unexpected private details",
        sourceUrl: "https://mail.google.com/mail/u/0/",
        destination: { _tag: "InAvazal" },
        status: "sent",
        reason: null,
        at: "2026-12-03T10:00:00Z",
        settledAt: "2026-12-03T10:00:01Z",
      })
    );
    expect(run).toMatchObject({ title: GMAIL_RESULT, externalUrl: null });
    expect(runEntry(run, ledgerTriggers.runWords)).toMatchObject({
      dm: null,
      label: "Recorded",
      result: GMAIL_RESULT,
    });
  });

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
