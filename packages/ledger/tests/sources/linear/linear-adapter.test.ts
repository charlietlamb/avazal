import { describe, expect, test } from "bun:test";
import { Headers } from "@effect/platform";
import { DateTime, Effect, Either } from "effect";
import { linear, signLinear } from "../../../src/intake/schemes/linear";
import { SourceId } from "../../../src/schema/ids";
import { linearAdapter } from "../../../src/sources/linear/linear-adapter";

const issue = {
  id: "a9e2c1d4-0000-4000-8000-000000000012",
  identifier: "ENG-12",
  title: "Fix checkout totals",
  description: "Rounds the cart total once.",
  priorityLabel: "High",
  priority: 2,
  createdAt: "2026-12-04T10:00:00.000Z",
  updatedAt: "2026-12-05T11:00:00.000Z",
  state: { name: "In Progress", type: "started" },
  assignee: { id: "u2", name: "Grace" },
  team: { key: "ENG" },
  labels: [{ name: "bug" }],
};
const actor = {
  id: "u1",
  type: "user",
  name: "Ada",
  avatarUrl: "https://linear.app/ada.png",
};
const url = "https://linear.app/acme/issue/ENG-12/fix-checkout";

const map = (event: string, body: unknown) =>
  Effect.runSync(
    Effect.either(
      linearAdapter.map(
        {
          body,
          deliveryId: "dlv_1",
          headers: { "linear-event": event, "linear-delivery": "d1" },
          receivedAt: DateTime.unsafeMake(Date.UTC(2026, 11, 5)),
          sourceId: SourceId.make("src_linear"),
        },
        { mapping: undefined }
      )
    )
  );

const mapped = (event: string, body: unknown) =>
  Either.getOrThrow(map(event, body));

describe("linear adapter", () => {
  test("an agent app posing as a user is stored as an app", () => {
    const [created] = mapped("Issue", {
      action: "create",
      type: "Issue",
      actor: { id: "c1", type: "user", name: "Capy" },
      url,
      data: issue,
    });
    expect(String(created?.event.actor)).toBe("linear:app:c1");
    expect(created?.event.data).toMatchObject({ actorName: "Capy" });
  });

  test("an issue created keeps its key, state and author", () => {
    const [created] = mapped("Issue", {
      action: "create",
      type: "Issue",
      actor,
      url,
      data: issue,
    });
    expect(created?.eventKey).toBe(`issue:${issue.id}:created`);
    expect(created?.event).toMatchObject({
      type: "linear.issue.created",
      subject: "linear:ENG-12",
      actor: "linear:user:u1",
      title: "Fix checkout totals",
      text: "Rounds the cart total once.",
      url,
      data: {
        key: "ENG-12",
        state: "In Progress",
        stateType: "started",
        assignee: "Grace",
        assigneeId: "u2",
        priority: "High",
        priorityNumber: 2,
        labels: ["bug"],
        createdAt: issue.createdAt,
        actorName: "Ada",
        actorImage: "https://linear.app/ada.png",
      },
    });
  });

  test("a state change is a move, an assignee change an assignment and a label change a labelling", () => {
    const update = (updatedFrom: object) =>
      mapped("Issue", {
        action: "update",
        type: "Issue",
        actor,
        url,
        updatedFrom,
        data: issue,
      }).map(({ event }) => String(event.type));
    expect(update({ stateId: "s0" })).toEqual(["linear.issue.moved"]);
    expect(update({ assigneeId: null })).toEqual(["linear.issue.assigned"]);
    expect(update({ labelIds: [] })).toEqual(["linear.issue.labeled"]);
    expect(update({ stateId: "s0", labelIds: [] })).toEqual([
      "linear.issue.moved",
    ]);
    expect(update({ title: "Old" })).toEqual([]);
  });

  test("assignment mapping distinguishes absent details, explicit removal, and the assignee ID", () => {
    const assigned = (data: object) =>
      mapped("Issue", {
        action: "update",
        type: "Issue",
        actor,
        updatedFrom: { assigneeId: "u2" },
        data: { ...issue, assignee: undefined, ...data },
      })[0]?.event.data;
    expect(assigned({})).not.toHaveProperty("assigneeId");
    expect(assigned({ assignee: null })).toHaveProperty("assigneeId", null);
    expect(assigned({ assigneeId: null })).toHaveProperty("assigneeId", null);
    expect(assigned({ assigneeId: "u3", priority: 1 })).toMatchObject({
      assigneeId: "u3",
      priorityNumber: 1,
    });
  });

  test("a comment without a top-level url links to its issue, and one on a project update is skipped", () => {
    const comment = (data: object) =>
      mapped("Comment", {
        action: "create",
        type: "Comment",
        actor,
        data: {
          id: "c2",
          body: "Looks good",
          createdAt: issue.createdAt,
          ...data,
        },
      });
    expect(
      comment({
        issueId: issue.id,
        issue: {
          id: issue.id,
          identifier: "ENG-12",
          title: issue.title,
          teamId: "t1",
          url,
        },
      })[0]?.event
    ).toMatchObject({ subject: "linear:ENG-12", url });
    expect(
      comment({ projectUpdateId: "pu1", issueId: null, issue: null })
    ).toEqual([]);
  });

  test("comments, projects and cycles map to their own subjects", () => {
    expect(
      mapped("Comment", {
        action: "create",
        type: "Comment",
        actor,
        data: {
          id: "c1",
          body: "Shipped",
          createdAt: issue.createdAt,
          issue: { id: issue.id, identifier: "ENG-12", title: issue.title },
        },
      })[0]?.event
    ).toMatchObject({
      type: "linear.comment.created",
      subject: "linear:ENG-12",
      text: "Shipped",
    });
    expect(
      mapped("Project", {
        action: "update",
        type: "Project",
        actor,
        updatedFrom: { statusId: "p0" },
        data: {
          id: "p1",
          name: "Checkout",
          slugId: "checkout-1a2b",
          createdAt: issue.createdAt,
          updatedAt: issue.updatedAt,
          status: { name: "In Progress", type: "started" },
        },
      })[0]?.event
    ).toMatchObject({
      type: "linear.project.status_changed",
      subject: "linear-project:checkout-1a2b",
      data: { status: "In Progress" },
    });
    expect(
      mapped("Cycle", {
        action: "update",
        type: "Cycle",
        updatedFrom: { completedAt: null },
        data: {
          id: "y1",
          number: 4,
          createdAt: issue.createdAt,
          completedAt: issue.updatedAt,
          team: { key: "ENG" },
        },
      })[0]?.event
    ).toMatchObject({
      type: "linear.cycle.completed",
      subject: "linear-cycle:ENG/4",
      title: "ENG Cycle 4",
    });
  });

  test("an unknown entity maps to nothing and a malformed issue fails", () => {
    expect(mapped("Reaction", { action: "create", type: "Reaction" })).toEqual(
      []
    );
    expect(Either.isLeft(map("Issue", { action: "create", data: {} }))).toBe(
      true
    );
  });
});

describe("linear scheme", () => {
  const body = new TextEncoder().encode('{"type":"Issue"}');
  const signature = signLinear("secret", body);
  test("accepts the Linear-Signature of the raw body", () => {
    expect(
      linear(
        {
          body,
          headers: Headers.fromInput({
            "linear-delivery": "d1",
            "linear-signature": signature,
          }),
        },
        ["secret"],
        0
      )
    ).toEqual(Either.right({ deliveryKey: "d1" }));
  });
  test("refuses a wrong or missing signature", () => {
    expect(
      linear(
        {
          body,
          headers: Headers.fromInput({
            "linear-delivery": "d1",
            "linear-signature": "00",
          }),
        },
        ["secret"],
        0
      )
    ).toEqual(Either.left("signature"));
    expect(linear({ body, headers: Headers.empty }, ["secret"], 0)).toEqual(
      Either.left("unsigned")
    );
  });
});
