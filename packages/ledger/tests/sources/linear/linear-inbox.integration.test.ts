import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Clock, DateTime, Effect, Layer, Schema } from "effect";
import { AskDeriverLive } from "../../../src/asks/store/ask-deriver-live";
import { EventInput } from "../../../src/schema/envelope";
import { SourceId } from "../../../src/schema/ids";
import { linearAdapter } from "../../../src/sources/linear/linear-adapter";
import { asksOf, deriveAsks } from "../../asks/ask-support";
import {
  CHARLIE,
  group,
  inboxServices,
  join,
  personOf,
} from "../../inbox/inbox-support";
import { append, seedSource, withStore } from "../../support/test-store";

const layer = withStore(Layer.merge(inboxServices, AskDeriverLive));
const ASSIGNEE = "linear:user:u1";
const APP = { id: "workflow", type: "application", name: "Workflow" };
const PERSON = { id: "u2", type: "user", name: "Ada" };
const OTHER = "slack:user:T1:UALICE";
const SOURCE = SourceId.make("src_linear");
const encodeEvent = Schema.encodeSync(EventInput);

const issueUpdates = (org: string, sourceKind = "linear_app") =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE, sourceKind);
    yield* join(org, ASSIGNEE, personOf(CHARLIE));
    yield* join(org, "linear:user:u2", personOf(OTHER));
    let time = (yield* Clock.currentTimeMillis) - 60_000;
    const createdAt = new Date(time).toISOString();
    return (
      actor: typeof APP,
      updatedFrom: Record<string, unknown>,
      stateType: string,
      priority: number
    ) =>
      Effect.gen(function* () {
        time += 1000;
        const receivedAt = DateTime.unsafeMake(time);
        const items = yield* linearAdapter.map(
          {
            deliveryId: `dlv_${time}`,
            headers: { "linear-event": "Issue" },
            receivedAt,
            sourceId: SOURCE,
            body: {
              action: "update",
              actor,
              type: "Issue",
              updatedFrom,
              data: {
                id: "issue-12",
                identifier: "ENG-12",
                title: "Fix checkout totals",
                assigneeId: "u1",
                createdAt,
                updatedAt: DateTime.formatIso(receivedAt),
                priority,
                priorityLabel: priority === 1 ? "Urgent" : "High",
                state: { name: stateType, type: stateType },
                labels: [{ name: "checkout" }],
              },
            },
          },
          { mapping: undefined }
        );
        expect(items).toHaveLength(1);
        yield* append(org, {
          sourceId: SOURCE,
          mode: "live",
          items: items.map(({ event, refTier }) => ({
            event: encodeEvent(event),
            refTier,
            basis: linearAdapter.basis,
          })),
        });
        yield* deriveAsks(org);
        return items[0]?.event;
      });
  });

it.live(layer)("Linear webhook Inbox lifecycle", (test) => {
  test.effect(
    "a priority-only escalation opens an already assigned issue",
    () =>
      Effect.gen(function* () {
        const org = "org_linear_priority_inbox";
        const update = yield* issueUpdates(org);
        yield* update(PERSON, { assigneeId: null }, "unstarted", 2);
        expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);
        yield* update(PERSON, { priority: 2 }, "unstarted", 1);
        expect(yield* group(org, CHARLIE, "needsYou")).toMatchObject([
          { reason: "issue", action: "urgentIssue" },
        ]);
        expect(yield* group(org, OTHER, "needsYou")).toEqual([]);
      })
  );

  test.effect(
    "a priority escalation still opens the issue when labels change",
    () =>
      Effect.gen(function* () {
        const org = "org_linear_priority_and_labels";
        const update = yield* issueUpdates(org);
        yield* update(PERSON, { assigneeId: null }, "unstarted", 2);
        const event = yield* update(
          PERSON,
          { labelIds: [], priority: 2 },
          "unstarted",
          1
        );
        expect(event).toMatchObject({
          type: "linear.issue.priority_changed",
          data: { labels: ["checkout"], priorityNumber: 1 },
        });
        expect(yield* group(org, CHARLIE, "needsYou")).toMatchObject([
          { action: "urgentIssue" },
        ]);
      })
  );

  for (const [initial, state, priority, changed] of [
    ["urgentIssue", "unstarted", 1, { priority: 1 }],
    ["inProgressIssue", "started", 2, { stateId: "started" }],
  ] as const) {
    test.effect(
      `clears ${initial} when the issue is no longer Urgent or In Progress`,
      () =>
        Effect.gen(function* () {
          const org = `org_linear_unqualified_${initial}`;
          const update = yield* issueUpdates(org);
          yield* update(PERSON, { assigneeId: null }, state, priority);
          expect(yield* group(org, CHARLIE, "needsYou")).toMatchObject([
            { action: initial },
          ]);
          yield* update(APP, changed, "unstarted", 2);
          expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);
          expect(yield* group(org, CHARLIE, "done")).toMatchObject([
            { cause: { _tag: "resolved", by: "withdrawn" } },
          ]);
          yield* update(PERSON, { priority: 2 }, "unstarted", 1);
          expect(yield* group(org, CHARLIE, "needsYou")).toMatchObject([
            { action: "urgentIssue" },
          ]);
        })
    );
  }

  for (const sourceKind of ["linear_app", "generic"]) {
    test.effect(`a workflow move from a ${sourceKind} source`, () =>
      Effect.gen(function* () {
        const org = `org_linear_workflow_inbox_${sourceKind}`;
        const update = yield* issueUpdates(org, sourceKind);
        yield* update(APP, { stateId: "todo" }, "started", 2);
        expect((yield* asksOf(org)).map(({ asker }) => asker)).toEqual(
          sourceKind === "linear_app" ? ["linear:app:workflow"] : []
        );
        expect(yield* group(org, CHARLIE, "needsYou")).toEqual(
          sourceKind === "linear_app"
            ? [
                expect.objectContaining({
                  reason: "issue",
                  action: "inProgressIssue",
                  asker: expect.objectContaining({
                    actor: "linear:app:workflow",
                  }),
                }),
              ]
            : []
        );
        expect(yield* group(org, OTHER, "needsYou")).toEqual([]);
      })
    );
  }
});
