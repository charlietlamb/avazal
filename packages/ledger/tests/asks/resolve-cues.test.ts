import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import type { CueEvent } from "../../src/asks/cues/addressees";
import {
  type AskParties,
  resolveCueOf,
  workResolveCueOf,
} from "../../src/asks/cues/resolve-cues";

const MAYA = "slack:user:T1:UMAYA";
const DAN = "slack:user:T1:UDAN";
const PRIYA = "slack:user:T1:UPRIYA";
const ADA = "github:user:ada";
const GRACE = "github:user:grace";

const reply: AskParties = { kind: "reply", addressee: DAN, asker: MAYA };
const decide: AskParties = { kind: "decide", addressee: GRACE, asker: ADA };

const event = (
  type: string,
  actor: string,
  data = {},
  sourceKind?: string
): CueEvent => ({
  id: "evt_1",
  type,
  ...(sourceKind === undefined ? {} : { sourceKind }),
  subject: "slack:C1/2.000",
  actor,
  occurredAt: new Date("2026-12-06T10:00:00Z"),
  data,
});

const resolved = (ask: AskParties, found: CueEvent) =>
  Option.map(resolveCueOf(ask, found), (cue) => ({
    by: cue.resolvedAs,
    judge: cue.judge._tag === "required" ? cue.judge.question : "none",
  }));

const posted = (actor: string) => event("slack.message.posted", actor);

describe("resolve cues", () => {
  test("the addressee's reply answers without the judge", () => {
    expect(resolved(reply, posted(DAN))).toEqual(
      Option.some({ by: "answered", judge: "none" })
    );
  });

  test("a teammate's reply needs the answers question", () => {
    expect(resolved(reply, posted(PRIYA))).toEqual(
      Option.some({ by: "teammate", judge: "answers" })
    );
  });

  test("an app never answers or withdraws a reply ask", () => {
    expect(resolved(reply, posted("slack:bot:T1:B1"))).toEqual(Option.none());
    const appText = { provenance: { text: "agent" } };
    for (const actor of [PRIYA, MAYA, DAN]) {
      expect(
        resolved(reply, event("slack.message.posted", actor, appText))
      ).toEqual(Option.none());
    }
  });

  test("a bot's merge or close still settles a review request", () => {
    for (const [type, by] of [
      ["github.pull_request.merged", "answered"],
      ["github.pull_request.closed", "withdrawn"],
    ] as const) {
      expect(
        resolved(
          decide,
          event(type, "github:bot:mergify", {
            provenance: { text: "agent" },
          })
        )
      ).toEqual(Option.some({ by, judge: "none" }));
    }
  });

  test("the asker's reply needs the withdraws question", () => {
    expect(resolved(reply, posted(MAYA))).toEqual(
      Option.some({ by: "withdrawn", judge: "withdraws" })
    );
  });

  test("a review from the reviewer answers a review request", () => {
    expect(resolved(decide, event("github.review.approved", GRACE))).toEqual(
      Option.some({ by: "answered", judge: "none" })
    );
    expect(
      resolved(decide, event("github.review.commented", "github:user:bo"))
    ).toEqual(Option.none());
  });

  test("a merge by anyone answers a review request", () => {
    expect(resolved(decide, event("github.pull_request.merged", ADA))).toEqual(
      Option.some({ by: "answered", judge: "none" })
    );
  });

  test("closing the PR unmerged withdraws a review request", () => {
    expect(resolved(decide, event("github.pull_request.closed", ADA))).toEqual(
      Option.some({ by: "withdrawn", judge: "none" })
    );
  });

  test("removing the review request withdraws only that reviewer's ask", () => {
    const removed = (reviewer: string) =>
      event("github.pull_request.review_request_removed", ADA, {
        requestedReviewer: reviewer,
      });
    expect(resolved(decide, removed(GRACE))).toEqual(
      Option.some({ by: "withdrawn", judge: "none" })
    );
    expect(resolved(decide, removed("github:user:bo"))).toEqual(Option.none());
  });

  test("cues never cross ask kinds", () => {
    expect(resolved(decide, posted(GRACE))).toEqual(Option.none());
    expect(resolved(reply, event("github.review.approved", DAN))).toEqual(
      Option.none()
    );
  });
});

test("only terminal provider lifecycle cues finish referenced work", () => {
  expect(workResolveCueOf("github.pull_request.merged", {})).toBe("shipped");
  expect(workResolveCueOf("github.pull_request.closed", {})).toBe("closed");
  expect(workResolveCueOf("github.pull_request.reopened", {})).toBe("open");
  expect(workResolveCueOf("github.review.approved", {})).toBeUndefined();
  expect(
    workResolveCueOf("linear.issue.moved", {
      stateType: "completed",
      state: "Released",
    })
  ).toBe("shipped");
  expect(
    workResolveCueOf("linear.issue.moved", { stateType: "canceled" })
  ).toBe("canceled");
  expect(
    workResolveCueOf("linear.issue.moved", {
      stateType: "started",
      state: "Done",
    })
  ).toBe("open");
  expect(
    workResolveCueOf("linear.issue.updated", { stateType: "completed" })
  ).toBeUndefined();
});

test("re-requesting the original reviewer clears only their changes-requested ask", () => {
  const authored: AskParties = {
    kind: "decide",
    reason: "pr",
    addressee: ADA,
    asker: GRACE,
    eventType: "github.review.changes_requested",
  };
  const open: AskParties = {
    ...authored,
    eventType: "github.pull_request.opened",
  };
  const rerequest = (requestedReviewer: string) =>
    event(
      "github.pull_request.review_requested",
      ADA,
      { requestedReviewer },
      "github_app"
    );

  expect(resolved(authored, rerequest(GRACE))).toEqual(
    Option.some({ by: "answered", judge: "none" })
  );
  expect(resolved(authored, rerequest("github:user:bo"))).toEqual(
    Option.none()
  );
  expect(resolved(open, rerequest(GRACE))).toEqual(Option.none());
  expect(resolved(authored, event("github.review.approved", ADA))).toEqual(
    Option.none()
  );
  for (const ask of [authored, open]) {
    expect(
      resolved(ask, event("github.pull_request.merged", GRACE, {}, "github"))
    ).toEqual(Option.some({ by: "answered", judge: "none" }));
    expect(
      resolved(
        ask,
        event("github.pull_request.closed", GRACE, {}, "github_app")
      )
    ).toEqual(Option.some({ by: "withdrawn", judge: "none" }));
  }
});

test("Linear takes an issue off the old assignee only when a different assignee or removal is known", () => {
  const assigned: AskParties = {
    kind: "decide",
    reason: "issue",
    addressee: "linear:user:u2",
    asker: "linear:user:u1",
  };
  for (const type of ["linear.issue.assigned", "linear.issue.moved"]) {
    for (const assigneeId of [null, "u3"]) {
      expect(
        resolved(
          assigned,
          event(type, "linear:app:workflow", { assigneeId }, "linear_app")
        )
      ).toEqual(Option.some({ by: "withdrawn", judge: "none" }));
    }
    for (const data of [{}, { assigneeId: "u2" }]) {
      expect(
        resolved(assigned, event(type, assigned.asker, data, "linear_app"))
      ).toEqual(Option.none());
    }
  }
});

test("human-shaped provider actors from generic sources cannot resolve native asks", () => {
  const pr = {
    ...decide,
    reason: "pr",
    eventType: "github.review.changes_requested",
  } as const;
  for (const type of [
    "github.pull_request.merged",
    "github.pull_request.closed",
    "github.pull_request.review_requested",
  ]) {
    const spoofed = event(type, GRACE, { requestedReviewer: ADA }, "generic");
    expect(resolved(pr, spoofed)).toEqual(Option.none());
    if (type !== "github.pull_request.review_requested") {
      expect(Option.isSome(resolved(decide, spoofed))).toBe(true);
    }
  }
  const issue = {
    ...decide,
    reason: "issue",
    addressee: "linear:user:u2",
  } as const;
  for (const type of [
    "linear.issue.assigned",
    "linear.issue.moved",
    "linear.issue.priority_changed",
  ]) {
    expect(
      resolved(
        issue,
        event(type, "linear:user:u1", { assigneeId: null }, "generic")
      )
    ).toEqual(Option.none());
  }
});
