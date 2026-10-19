import { describe, expect, test } from "bun:test";
import { NO_EDITS } from "@/components/dev/mail-fixture-edits";
import {
  type FixtureState,
  fixtureInbox,
} from "@/components/dev/mail-fixtures";
import type { MailView } from "@/mail/mail-view";
import { viewIntro } from "@/mail/reader-intro";

const introFor = (state: FixtureState, view: MailView) => {
  const inbox = fixtureInbox(state, view, NO_EDITS);
  return inbox.status === "ready" ? viewIntro(view, null, inbox.page) : null;
};

describe("viewIntro", () => {
  test("an empty Needs reply reads as inbox zero", () => {
    expect(introFor("empty", { tab: "needs_reply" })).toEqual({
      title: "You're all caught up",
      subtitle: "0 waiting on others · 0 updates",
      browsable: false,
    });
  });

  test("the drafts folder counts the threads with a draft to review", () => {
    expect([
      introFor("default", { folder: "drafts" }),
      introFor("empty", { folder: "drafts" }),
    ]).toEqual([
      {
        title: "4 drafts",
        subtitle: "Replies Avazal wrote and messages you started",
        browsable: true,
      },
      {
        title: "No drafts",
        subtitle: "Replies Avazal wrote and messages you started",
        browsable: false,
      },
    ]);
  });
});
