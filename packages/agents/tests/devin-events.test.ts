import { describe, expect, test } from "bun:test";
import {
  type DevinSession,
  devinState,
  isDevinQuiet,
  messageEvent,
  sessionEvents,
} from "../src/harness/devin/devin-events";

const session = (
  status: string,
  status_detail: string | null = null
): DevinSession => ({
  session_id: "s1",
  url: "https://app.devin.ai/sessions/s1",
  status,
  status_detail,
  pull_requests: [],
});

describe("devinState", () => {
  test.each([
    ["new", null, "working"],
    ["running", "working", "working"],
    ["running", "waiting_for_user", "needs_input"],
    ["running", "waiting_for_approval", "needs_input"],
    ["running", "finished", "review"],
    ["suspended", "inactivity", "review"],
    ["suspended", "out_of_credits", "failed"],
    ["exit", null, "done"],
    ["error", null, "failed"],
    ["EXIT", null, "done"],
    ["blocked", null, "working"],
    ["", null, "working"],
  ] as const)("%s / %s is %s", (status, detail, expected) => {
    expect(devinState(session(status, detail))).toBe(expected);
  });

  test("an unknown status keeps polling", () => {
    expect(isDevinQuiet(session("starting"))).toBe(false);
  });

  test("polling stops once Devin waits on someone", () => {
    expect(isDevinQuiet(session("running", "working"))).toBe(false);
    expect(isDevinQuiet(session("running", "waiting_for_user"))).toBe(true);
  });

  test("a billing suspension says why", () => {
    expect(
      sessionEvents(session("suspended", "out_of_credits"))[0]?.event
    ).toEqual({
      _tag: "StateChanged",
      state: "failed",
      detail: "out of credits",
    });
  });

  test("pull requests carry their state in the dedupe key", () => {
    const [, pr] = sessionEvents({
      ...session("running", "working"),
      pull_requests: [
        { pr_url: "https://github.com/a/b/pull/1", pr_state: "merged" },
      ],
    });
    expect(pr).toMatchObject({
      event: { _tag: "PullRequest", state: "merged" },
      key: "pr:https://github.com/a/b/pull/1:merged",
    });
  });

  test("only Devin's own messages become text", () => {
    expect(
      messageEvent({ event_id: "e1", source: "user", message: "hi" }).event
    ).toBeNull();
    expect(
      messageEvent({ event_id: "e2", source: "devin", message: "On it" }).event
    ).toEqual({
      _tag: "TextDone",
      partId: "e2",
      text: "On it",
    });
  });

  test("turns Devin's file references into readable paths", () => {
    const event = messageEvent({
      event_id: "e3",
      source: "devin",
      message:
        'See <ref_snippet file="/home/ubuntu/repos/autumn/README.md" lines="25-58"/> and <ref_file file="/home/ubuntu/repos/autumn/package.json" />.',
    }).event;
    expect(event?._tag === "TextDone" && event.text).toBe(
      "See `README.md:25-58` and `package.json`."
    );
  });
});
