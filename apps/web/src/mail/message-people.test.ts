import { describe, expect, test } from "bun:test";
import { ThreadId } from "@avazal/schema/mail";
import { fixtureState } from "@/mail/fixtures";
import { threadById } from "@/mail/mail-selectors";
import {
  expandedRecipients,
  firstName,
  foldSummary,
  participantsSummary,
  recipientsLine,
  senderLabel,
} from "@/mail/message-people";

const state = fixtureState();
const { self } = state;

const thread = (id: string) => {
  const found = threadById(state, ThreadId.make(id));
  if (!found) {
    throw new Error(`missing thread ${id}`);
  }
  return found;
};

const message = (threadId: string, index: number) => {
  const found = thread(threadId).messages.at(index);
  if (!found) {
    throw new Error(`missing message ${index} in ${threadId}`);
  }
  return found;
};

describe("message people", () => {
  test("long threads with several senders summarise their participants", () => {
    expect(participantsSummary(thread("thr_pilot_redlines"), self)).toBe(
      "Daniel, Lena, Sam and you · 7 messages · 2 files"
    );
  });

  test("threads with one other sender or one message have no summary", () => {
    expect([
      participantsSummary(thread("thr_partner_meeting"), self),
      participantsSummary(thread("thr_lumen_intro"), self),
    ]).toEqual([null, null]);
  });

  test("recipients read with self as you and cc after a dot", () => {
    expect(
      recipientsLine(message("thr_pilot_redlines", -1), self, firstName)
    ).toBe("to you, Sam · cc Lena");
  });

  test("solo recipients can use full names", () => {
    expect(
      recipientsLine(
        message("thr_lumen_intro", 0),
        self,
        (contact) => contact.name
      )
    ).toBe("to you, Marcus Webb");
  });

  test("expanded messages use first names with cc and full names without", () => {
    expect([
      expandedRecipients(message("thr_pilot_redlines", -1), self),
      expandedRecipients(message("thr_usage_pricing", -1), self),
    ]).toEqual(["to you, Sam · cc Lena", "to Tom Becker"]);
  });

  test("folded messages list distinct senders with you last and their range", () => {
    expect(
      foldSummary(thread("thr_pilot_redlines").messages.slice(1, 5), self)
    ).toEqual({
      count: "4 more messages",
      detail: "Daniel, Lena, Sam, you · Oct 10 – 14",
    });
  });

  test("own messages show You as the sender", () => {
    expect([
      senderLabel(message("thr_pilot_redlines", 0).from, self),
      senderLabel(message("thr_pilot_redlines", 1).from, self),
    ]).toEqual(["You", "Daniel Ortiz"]);
  });
});
