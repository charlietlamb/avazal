import { describe, expect, test } from "bun:test";
import { ComposeDraft, ComposeDraftId } from "@avazal/schema/mail/ai";
import { Schema } from "effect";
import {
  type ComposeInput,
  EMPTY_COMPOSE,
  isBlankCompose,
  makeComposeSaver,
} from "@/mail/compose/compose-saver";
import {
  type ComposeValues,
  NO_TYPED,
  planSend,
} from "@/mail/compose/compose-send";

const DRAFT_ID = ComposeDraftId.make("mcmp_1");

const known = [{ name: "Maya Chen", email: "maya@northbeam.vc" }];

const fakeStore = () => {
  const calls: unknown[] = [];
  return {
    calls,
    store: {
      create: (fields: ComposeInput) => {
        calls.push(["create", fields.to]);
        return Promise.resolve(
          Schema.decodeUnknownSync(ComposeDraft)({
            id: DRAFT_ID,
            accountId: "macc_1",
            ...fields,
            updatedAt: new Date(0).toISOString(),
          })
        );
      },
      save: (id: ComposeDraftId, fields: ComposeInput) => {
        calls.push(["save", id, fields.to]);
        return Promise.resolve();
      },
      remove: (id: ComposeDraftId) => {
        calls.push(["remove", id]);
        return Promise.resolve();
      },
    },
  };
};

const saverWith = (store: ReturnType<typeof fakeStore>["store"]) =>
  makeComposeSaver({
    delayMs: 60_000,
    initial: null,
    onCreated: () => undefined,
    onError: () => undefined,
    store,
  });

const values = (fields: Partial<ComposeValues>): ComposeValues => ({
  ...EMPTY_COMPOSE,
  typed: NO_TYPED,
  ...fields,
});

describe("sending a compose with an address still typed in the To field", () => {
  test("commits the typed address and saves it before the send uses the draft", async () => {
    const { calls, store } = fakeStore();
    const saver = saverWith(store);
    saver.schedule({ ...EMPTY_COMPOSE, subject: "Pilot" });
    const plan = planSend(
      values({ subject: "Pilot", typed: { ...NO_TYPED, to: "maya" } }),
      known
    );
    const id = plan.kind === "ready" ? await saver.flush(plan.fields) : null;
    calls.push(["send", id]);
    expect(calls).toEqual([
      ["create", ["Maya Chen <maya@northbeam.vc>"]],
      ["send", DRAFT_ID],
    ]);
  });

  test("blocks the send with an inline error when the typed address is unknown", () => {
    expect(
      planSend(values({ typed: { ...NO_TYPED, to: "Nobody" } }), known)
    ).toEqual({
      kind: "blocked",
      row: "to",
      message:
        "Couldn't find “Nobody”. Type an email address, or the name of someone you've emailed.",
    });
  });

  test("needs a To recipient and keeps Bcc", () => {
    expect([
      planSend(values({ subject: "Hi" }), known),
      planSend(values({ bcc: ["board@acme.test"] }), known),
      planSend(
        values({ to: ["maya@northbeam.vc"], bcc: ["board@acme.test"] }),
        known
      ),
    ]).toEqual([
      { kind: "blocked", row: "to", message: "Add a recipient in To." },
      { kind: "blocked", row: "to", message: "Add a recipient in To." },
      {
        kind: "ready",
        fields: {
          ...EMPTY_COMPOSE,
          to: ["maya@northbeam.vc"],
          bcc: ["board@acme.test"],
        },
      },
    ]);
  });
});

describe("makeComposeSaver", () => {
  test("creates the draft on the first real edit and saves later edits to it", async () => {
    const { calls, store } = fakeStore();
    const saver = saverWith(store);
    saver.schedule({ ...EMPTY_COMPOSE, to: ["a@x.test"] });
    await saver.flush();
    saver.schedule({ ...EMPTY_COMPOSE, to: ["a@x.test", "b@x.test"] });
    await saver.flush();
    expect(calls).toEqual([
      ["create", ["a@x.test"]],
      ["save", DRAFT_ID, ["a@x.test", "b@x.test"]],
    ]);
  });

  test("leaving an untouched compose writes nothing", async () => {
    const { calls, store } = fakeStore();
    await saverWith(store).leave();
    expect(calls).toEqual([]);
  });

  test("leaving a compose that was emptied again discards it", async () => {
    const { calls, store } = fakeStore();
    const saver = saverWith(store);
    saver.schedule({ ...EMPTY_COMPOSE, subject: "Lunch" });
    await saver.flush();
    saver.schedule({ ...EMPTY_COMPOSE, body: "  " });
    await saver.leave();
    expect(calls).toEqual([
      ["create", []],
      ["save", DRAFT_ID, []],
      ["remove", DRAFT_ID],
    ]);
  });
});

describe("isBlankCompose", () => {
  test("whitespace alone is blank, a subject is not", () => {
    expect([
      isBlankCompose({ ...EMPTY_COMPOSE, body: "\n " }),
      isBlankCompose({ ...EMPTY_COMPOSE, subject: "Lunch" }),
    ]).toEqual([true, false]);
  });
});
