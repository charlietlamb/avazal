import { describe, expect, test } from "bun:test";
import type { FixtureState } from "@/components/dev/dev-states";
import { NO_EDITS } from "@/components/dev/mail/fixtures/mail-fixture-edits";
import { fixtureInbox } from "@/components/dev/mail/fixtures/mail-fixtures";
import { viewIntro } from "@/mail/reader/reader-intro";
import type { MailView } from "@/mail/state/mail-view";

const introFor = (state: FixtureState, view: MailView) => {
  const inbox = fixtureInbox(state, view, NO_EDITS);
  const intro =
    inbox.status === "ready" ? viewIntro(view, null, inbox.page) : null;
  return (
    intro && {
      title: intro.title,
      subtitle: intro.subtitle,
      hints: intro.hints.map((hint) => hint.label),
    }
  );
};

describe("viewIntro", () => {
  test("an empty Needs reply reads as inbox zero", () => {
    expect(introFor("empty", { tab: "needs_reply" })).toEqual({
      title: "You're all caught up",
      subtitle: "Nothing waiting on others and no new updates",
      hints: ["View waiting", "Skim updates", "Compose", "Command menu"],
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
        hints: ["Open first", "Move down / up", "Compose", "Command menu"],
      },
      {
        title: "No drafts",
        subtitle: "Replies Avazal wrote and messages you started",
        hints: ["Go to inbox", "Compose", "Command menu"],
      },
    ]);
  });

  test("the rescue folder counts its threads and never mentions drafts", () => {
    expect(introFor("empty", { folder: "rescue" })).toEqual({
      title: "Nothing from your contacts in spam",
      subtitle: "Mail Gmail put in spam from people you've written to",
      hints: ["Go to inbox", "Compose", "Command menu"],
    });
  });
});
