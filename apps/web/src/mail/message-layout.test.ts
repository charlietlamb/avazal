import { describe, expect, test } from "bun:test";
import { ThreadId } from "@avazal/schema/mail";
import { fixtureState } from "@/mail/fixtures";
import { threadById } from "@/mail/mail-selectors";
import { type MessageLayout, messageLayout } from "@/mail/message-layout";

const state = fixtureState();

const layout = (id: string, expanded = false) => {
  const thread = threadById(state, ThreadId.make(id));
  if (!thread) {
    throw new Error(`missing thread ${id}`);
  }
  return describeLayout(messageLayout({ thread, self: state.self, expanded }));
};

const describeLayout = (result: MessageLayout) => {
  if (result.kind === "solo") {
    return [`solo ${result.message.id}`];
  }
  return result.entries.map((entry) => {
    switch (entry.kind) {
      case "fold":
        return `fold ${entry.messages.map((message) => message.id).join(",")}`;
      case "new":
        return "new";
      default:
        return `${entry.kind} ${entry.message.id}`;
    }
  });
};

describe("message layout", () => {
  test("long threads fold the middle of the earlier messages", () => {
    expect(layout("thr_pilot_redlines")).toEqual([
      "collapsed msg_agreement",
      "fold msg_to_legal,msg_first_redlines,msg_eu_data,msg_call_offer",
      "collapsed msg_four_one",
      "expanded msg_retention",
    ]);
  });

  test("an expanded thread shows every earlier message collapsed", () => {
    expect(layout("thr_pilot_redlines", true)).toEqual([
      "collapsed msg_agreement",
      "collapsed msg_to_legal",
      "collapsed msg_first_redlines",
      "collapsed msg_eu_data",
      "collapsed msg_call_offer",
      "collapsed msg_four_one",
      "expanded msg_retention",
    ]);
  });

  test("a stale draft puts the newer reply under a New divider", () => {
    expect(layout("thr_partner_meeting")).toEqual([
      "collapsed msg_memo",
      "collapsed msg_partners_loved",
      "new",
      "expanded msg_tuesday_out",
    ]);
  });

  test("a single message thread renders solo", () => {
    expect(layout("thr_lumen_intro")).toEqual(["solo msg_lumen_intro"]);
  });
});
