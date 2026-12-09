import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Clock, Effect, Layer } from "effect";
import { AskDeriverLive } from "../../src/asks/store/ask-deriver-live";
import { deriveAsks } from "../asks/ask-support";
import { withStore } from "../support/test-store";
import { derive, pr, ticket, write } from "../work/work-support";
import {
  CHARLIE,
  group,
  inbox,
  inboxServices,
  join,
  personOf,
} from "./inbox-support";

const layer = withStore(Layer.merge(inboxServices, AskDeriverLive));
const AUTHOR = "github:user:ada";
const REVIEWER = "github:user:grace";
const ASSIGNEE = "linear:user:u1";
const NEXT = "linear:user:u2";

const timeline = (org: string, subject: string) =>
  Effect.map(Clock.currentTimeMillis, (now) => {
    let at = now - 60_000;
    return (
      type: string,
      actor: string,
      data: Record<string, unknown> = {}
    ) => {
      at += 1000;
      return write(org, subject, type, data, undefined, {
        actor,
        at: new Date(at).toISOString(),
      });
    };
  });

it.live(layer)("native open work", (test) => {
  test.effect(
    "a PR author moves from open to changes requested and back, until the PR closes",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_open_pr";
        const emit = yield* timeline(org, pr(1));
        yield* join(org, AUTHOR, personOf(CHARLIE));
        yield* emit("github.pull_request.opened", AUTHOR, {
          pullAuthor: AUTHOR,
        });
        yield* derive(org, 0);
        yield* deriveAsks(org);
        const open = group(org, CHARLIE, "needsYou");
        const [opened] = yield* open;
        expect(opened).toMatchObject({ reason: "pr", action: "openPr" });
        if (opened === undefined) {
          throw new Error("Expected the open PR");
        }
        yield* emit("github.review.changes_requested", REVIEWER, {
          pullAuthor: AUTHOR,
        });
        yield* deriveAsks(org);
        expect(yield* open).toMatchObject([
          { reason: "pr", action: "changesRequested" },
        ]);

        yield* emit("github.pull_request.review_requested", AUTHOR, {
          requestedReviewer: REVIEWER,
        });
        expect(yield* open).toMatchObject([{ reason: "pr", action: "openPr" }]);
        yield* emit("github.pull_request.closed", AUTHOR);
        expect(yield* open).toEqual([]);
        const { item } = yield* inbox(org, CHARLIE, (store) =>
          store.get(opened.ask)
        ).pipe(Effect.orDie);
        expect(item).toMatchObject({
          reason: "pr",
          stage: "done",
          cause: {
            _tag: "resolved",
            by: "withdrawn",
            event: { type: "github.pull_request.closed" },
          },
        });
      })
  );

  test.effect(
    "an Urgent issue appears for its assignee, transfers on reassignment and clears on cancellation",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_linear_assignment";
        const emit = yield* timeline(org, ticket(1));
        const urgent = {
          priority: "Urgent",
          priorityNumber: 1,
          stateType: "unstarted",
        };
        const otherViewer = "slack:user:T1:UALICE";
        yield* join(org, ASSIGNEE, personOf(CHARLIE));
        yield* join(org, NEXT, personOf(otherViewer));
        yield* emit("linear.issue.assigned", ASSIGNEE, {
          ...urgent,
          assigneeId: "u1",
        });
        yield* derive(org, 0);
        yield* deriveAsks(org);
        expect(yield* group(org, CHARLIE, "needsYou")).toMatchObject([
          { reason: "issue", action: "urgentIssue" },
        ]);
        expect(yield* group(org, otherViewer, "needsYou")).toEqual([]);

        yield* emit("linear.issue.moved", ASSIGNEE, {
          ...urgent,
          stateType: "started",
        });
        expect(yield* group(org, CHARLIE, "needsYou")).toHaveLength(1);
        yield* emit("linear.issue.assigned", ASSIGNEE, {
          ...urgent,
          assigneeId: "u2",
        });
        yield* deriveAsks(org);
        expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);
        expect(yield* group(org, CHARLIE, "done")).toMatchObject([
          { cause: { _tag: "resolved", by: "withdrawn" } },
        ]);
        expect(yield* group(org, otherViewer, "needsYou")).toMatchObject([
          { action: "urgentIssue" },
        ]);

        yield* emit("linear.issue.moved", ASSIGNEE, {
          ...urgent,
          assigneeId: "u2",
          stateType: "canceled",
        });
        yield* derive(org, 0);
        yield* deriveAsks(org);
        expect(yield* group(org, otherViewer, "needsYou")).toEqual([]);
        expect(yield* group(org, otherViewer, "done")).toMatchObject([
          { cause: { _tag: "finished", news: "wontShip" } },
        ]);
      })
  );
});
