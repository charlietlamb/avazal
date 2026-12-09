import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { askIdOf } from "../../src/asks/ask-id";
import {
  ADA,
  addressees,
  DAN,
  event,
  GRACE,
  mention,
  ORG,
  PR,
  plan,
  ROOT,
  review,
} from "./plan-support";

describe("ask plan addressing", () => {
  test("a mention addresses each mentioned Slack user by actor key", () => {
    expect(addressees(plan(mention("UDAN", "UINES")))).toEqual([
      DAN,
      "slack:user:T1:UINES",
    ]);
  });

  test("a review request addresses the requested reviewer as a decide ask", () => {
    const [write] = plan(review(ADA, GRACE)).writes;
    expect(write).toMatchObject({
      id: askIdOf(ORG, PR, GRACE),
      addressee: GRACE,
      asker: ADA,
      kind: "decide",
      reason: "review",
      closes: Option.none(),
    });
  });

  test("nobody asks themselves and agents neither ask nor get asked", () => {
    expect(addressees(plan(mention("UMAYA")))).toEqual([]);
    expect(plan(review(GRACE, GRACE)).writes).toEqual([]);
    expect(plan(review("github:bot:renovate", GRACE)).writes).toEqual([]);
    expect(plan(review(ADA, "github:bot:copilot")).writes).toEqual([]);
    const fromBot = event({
      actor: "slack:bot:T1:B1",
      data: { teamId: "T1", mentions: ["UDAN"] },
    });
    expect(addressees(plan(fromBot))).toEqual([]);
  });

  test("bots stored under user keys neither ask nor get asked", () => {
    expect(plan(review("github:user:ghost", GRACE)).writes).toEqual([]);
    expect(plan(review(ADA, "github:user:copilot")).writes).toEqual([]);
    const capy = event({
      type: "github.pull_request.review_requested",
      subject: PR,
      actor: "linear:user:capy-id",
      data: { requestedReviewer: GRACE, actorName: "Capy" },
    });
    expect(plan(capy).writes).toEqual([]);
    expect(
      plan(review("linear:user:ada-id", GRACE)).writes.map((w) => w.asker)
    ).toEqual(["linear:user:ada-id"]);
  });

  test("text an app wrote neither asks nor resolves, whatever its actor", () => {
    const appPost = event({
      actor: "slack:user:T1:ULINEAR",
      data: {
        teamId: "T1",
        mentions: ["UDAN"],
        provenance: { text: "agent" },
      },
    });
    expect(plan(appPost)).toMatchObject({ writes: [], judge: false });
  });

  test("one addressee gets one ask even when several cues name them", () => {
    const reply = event({
      id: "evt_2",
      subject: "slack:C1/2.000",
      data: { teamId: "T1", mentions: ["UDAN"] },
    });
    expect(addressees(plan(reply, { root: ROOT, rootAuthor: DAN }))).toEqual([
      DAN,
    ]);
  });
});

describe("native open work", () => {
  test("human-shaped provider actors from generic sources cannot create native asks", () => {
    for (const type of [
      "github.pull_request.opened",
      "github.pull_request.reopened",
      "github.review.changes_requested",
    ]) {
      expect(
        plan(
          event({
            type,
            sourceKind: "generic",
            subject: PR,
            actor: ADA,
            data: { pullAuthor: ADA },
          })
        ).writes
      ).toEqual([]);
    }
    for (const type of [
      "linear.issue.assigned",
      "linear.issue.moved",
      "linear.issue.priority_changed",
    ]) {
      expect(
        plan(
          event({
            type,
            sourceKind: "generic",
            subject: "linear:ENG-12",
            actor: "linear:user:ada",
            data: { assigneeId: "ada", stateType: "started" },
          })
        ).writes
      ).toEqual([]);
    }
  });

  test("opening a PR addresses its author even when they opened it themselves", () => {
    const opened = plan(
      event({
        type: "github.pull_request.opened",
        sourceKind: "github_app",
        subject: PR,
        actor: ADA,
        data: { pullAuthor: ADA },
      }),
      { judge: true }
    );
    expect(opened).toMatchObject({ targeted: false, judge: false });
    expect(opened.writes).toMatchObject([
      { addressee: ADA, asker: ADA, reason: "pr" },
    ]);
  });

  test("changes requested addresses the author, without replacing the open PR", () => {
    const base = { subject: PR, data: { pullAuthor: ADA } };
    const [opened] = plan(
      event({
        ...base,
        type: "github.pull_request.opened",
        sourceKind: "github_app",
        actor: ADA,
      })
    ).writes;
    if (!opened) {
      throw new Error("Expected the open PR");
    }
    const [changes] = plan(
      event({
        ...base,
        type: "github.review.changes_requested",
        sourceKind: "github_app",
        actor: GRACE,
        occurredAt: new Date("2026-12-06T11:00:00Z"),
      }),
      { open: [{ ...opened, seq: 1 }] }
    ).writes;
    expect(changes).toMatchObject({
      addressee: ADA,
      asker: GRACE,
      reason: "pr",
      closes: Option.none(),
    });
    expect(changes?.id).not.toBe(opened.id);
  });

  test("assigned and moved issues ask only the known in-progress or Urgent assignee", () => {
    const assigneeId = "ada";
    const assigned = (type: string, data: Record<string, unknown>) =>
      plan(
        event({
          type,
          sourceKind: "linear_app",
          actor: `linear:user:${assigneeId}`,
          data,
        })
      );
    for (const type of ["linear.issue.assigned", "linear.issue.moved"]) {
      for (const data of [
        { stateType: "started" },
        { stateType: "unstarted", priorityNumber: 1 },
      ]) {
        expect(assigned(type, { ...data, assigneeId }).writes).toMatchObject([
          { addressee: "linear:user:ada", reason: "issue" },
        ]);
      }
      for (const data of [
        { stateType: "started" },
        { stateType: "started", assigneeId: null },
        { stateType: "unstarted", priorityNumber: 2, assigneeId },
        { stateType: "unstarted", priority: "Urgent", assigneeId },
        { stateType: "completed", priorityNumber: 1, assigneeId },
      ]) {
        expect(assigned(type, data).writes).toEqual([]);
      }
    }
    expect(
      assigned("linear.issue.created", { stateType: "started", assigneeId })
        .writes
    ).toEqual([]);
  });
});
