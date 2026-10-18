import { describe, expect, test } from "bun:test";
import {
  type Draft,
  DraftId,
  Message,
  MessageId,
  ThreadId,
} from "@avazal/schema/mail";
import { DateTime, Schema } from "effect";
import { FIXTURE_NOW, fixtureState } from "@/mail/fixtures";
import { mailCounts, threadById, threadsForView } from "@/mail/mail-selectors";
import { type MailInput, type MailState, reduce } from "@/mail/mail-state";
import { isDraftStale } from "@/mail/thread";

const redlines = ThreadId.make("thr_pilot_redlines");
const partnerMeeting = ThreadId.make("thr_partner_meeting");
const sentId = MessageId.make("msg_sent");

const run = (...inputs: MailInput[]) => inputs.reduce(reduce, fixtureState());

const subjects = (
  state: MailState,
  view: Parameters<typeof threadsForView>[1]
) => threadsForView(state, view).map((thread) => thread.subject);

const thread = (state: MailState, id: ThreadId) => {
  const found = threadById(state, id);
  if (!found) {
    throw new Error(`missing thread ${id}`);
  }
  return found;
};

const danielFollowUp = Schema.decodeUnknownSync(Message)({
  id: "msg_daniel_follow_up",
  threadId: "thr_pilot_redlines",
  from: { name: "Daniel Ortiz", email: "daniel@meridianfreight.com" },
  to: [{ name: "Charlie Lamb", email: "charlie@avazal.com" }],
  cc: [],
  sentAt: "2025-10-18T09:50:00Z",
  snippet: "Actually, legal wants 9 months",
  body: ["Actually, legal wants 9 months."],
  attachments: [],
  read: false,
});

describe("fixture mailbox", () => {
  test("matches the counts shown in Paper", () => {
    expect(mailCounts(fixtureState())).toEqual({
      inbox: 8,
      drafts: 5,
      reminders: 2,
      needsReply: 4,
      waiting: 2,
      updates: 18,
      investors: 3,
      customers: 5,
      draftsReady: 3,
    });
  });

  test("lists needs reply newest first", () => {
    expect(subjects(fixtureState(), "needs-reply")).toEqual([
      "Partner meeting next week?",
      "Pilot contract redlines",
      "Intro: Avazal and Lumen Health",
      "Harbor PM call notes",
    ]);
  });
});

describe("triage commands", () => {
  test("done removes a thread from needs reply and adds it to done", () => {
    const state = run({
      _tag: "MarkDone",
      threadId: redlines,
      at: FIXTURE_NOW,
    });
    expect(subjects(state, "needs-reply")).toEqual([
      "Partner meeting next week?",
      "Intro: Avazal and Lumen Health",
      "Harbor PM call notes",
    ]);
    expect(subjects(state, "done")).toEqual([
      "Pilot contract redlines",
      "Offsite venue options",
    ]);
  });

  test("remind moves a thread to reminders until the chosen time", () => {
    const until = DateTime.unsafeMake("2025-10-19T09:00:00Z");
    const state = run({ _tag: "Remind", threadId: redlines, at: until });
    expect(mailCounts(state).reminders).toBe(3);
    expect(subjects(state, "needs-reply")).not.toContain(
      "Pilot contract redlines"
    );
    expect(thread(state, redlines).status).toEqual({
      _tag: "reminder",
      at: until,
    });
  });

  test("marking every needs reply thread done reaches inbox zero", () => {
    const state = run(
      ...threadsForView(fixtureState(), "needs-reply").map(
        (candidate): MailInput => ({
          _tag: "MarkDone",
          threadId: candidate.id,
          at: FIXTURE_NOW,
        })
      )
    );
    const counts = mailCounts(state);
    expect([
      counts.needsReply,
      counts.inbox,
      counts.waiting,
      counts.updates,
    ]).toEqual([0, 0, 2, 18]);
  });
});

describe("stale drafts", () => {
  test("a synced message on a drafted thread makes the draft stale and blocks send", () => {
    const synced = run({ type: "message.synced", message: danielFollowUp });
    expect(isDraftStale(thread(synced, redlines), synced.self)).toBe(true);

    const afterSend = reduce(synced, {
      _tag: "SendDraft",
      threadId: redlines,
      at: FIXTURE_NOW,
      messageId: sentId,
    });
    expect(thread(afterSend, redlines).messages.length).toBe(8);
    expect(thread(afterSend, redlines).draft?.body).toStartWith(
      "Hi Daniel, 6 months"
    );
  });

  test("keep clears staleness without touching the body", () => {
    const state = run({ _tag: "KeepDraft", threadId: partnerMeeting });
    const kept = thread(state, partnerMeeting);
    expect(isDraftStale(kept, state.self)).toBe(false);
    expect(kept.draft?.body).toStartWith(
      "Hi Maya, great to hear. Tuesday at 3pm"
    );
  });

  test("update draft replaces the body with the regenerated one", () => {
    const before = fixtureState();
    expect(isDraftStale(thread(before, partnerMeeting), before.self)).toBe(
      true
    );
    const state = reduce(before, {
      _tag: "UpdateDraft",
      threadId: partnerMeeting,
    });
    const updated = thread(state, partnerMeeting);
    expect(isDraftStale(updated, state.self)).toBe(false);
    expect(updated.draft?.body).toBe(
      "Hi Maya, no problem. Wednesday at 2pm or Thursday at 3pm both work, and I'll bring Sam so we can go deep on the pipeline."
    );
  });

  test("sending a fresh draft appends it and moves the thread to waiting", () => {
    const state = run({
      _tag: "SendDraft",
      threadId: redlines,
      at: FIXTURE_NOW,
      messageId: sentId,
    });
    const sent = thread(state, redlines);
    expect(sent.messages.at(-1)?.body).toEqual([
      "Hi Daniel, 6 months with a 6 month extension at our option works for us. Lena, happy for you to make that change in 7.2 and send the final over. Sam's confirmed the data stays in the EU throughout.",
    ]);
    expect(subjects(state, "waiting")).toEqual([
      "Pilot contract redlines",
      "Re: Usage-based pricing questions",
      "Data room access",
    ]);
  });
});

describe("compose drafts", () => {
  const blank: Draft = {
    id: DraftId.make("drf_blank"),
    threadId: ThreadId.make("thr_blank"),
    kind: "new",
    to: [],
    cc: [],
    bcc: [],
    subject: "",
    body: "",
    basedOn: null,
    status: { _tag: "editing" },
  };
  const start: MailInput = { _tag: "StartCompose", draft: blank };
  const close: MailInput = { _tag: "CloseCompose", draftId: blank.id };

  test("closing an untouched compose discards it", () => {
    expect(mailCounts(run(start)).drafts).toBe(6);
    expect(mailCounts(run(start, close)).drafts).toBe(5);
  });

  test("closing a compose with a subject keeps it", () => {
    const state = run(
      start,
      {
        _tag: "SaveCompose",
        draftId: blank.id,
        fields: { to: [], cc: [], bcc: [], subject: "Lunch", body: "  " },
      },
      close
    );
    expect(mailCounts(state).drafts).toBe(6);
  });
});
