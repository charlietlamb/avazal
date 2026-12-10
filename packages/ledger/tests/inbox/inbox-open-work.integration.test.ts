import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Clock, Effect, Layer } from "effect";
import { AskDeriverLive } from "../../src/asks/store/ask-deriver-live";
import type { InboxItem } from "../../src/schema/inbox";
import { deriveAsks } from "../asks/ask-support";
import { execute, rows, seedSource, withStore } from "../support/test-store";
import { derive, message, pr, ticket, write } from "../work/work-support";
import {
  ask,
  askId,
  CHARLIE,
  group,
  inbox,
  inboxServices,
  join,
  personOf,
  post,
} from "./inbox-support";

const layer = withStore(Layer.merge(inboxServices, AskDeriverLive));
const AUTHOR = "github:user:ada";
const REVIEWER = "github:user:grace";
const ASSIGNEE = "linear:user:u1";
const NEXT = "linear:user:u2";

const timeline = (org: string, subject: string) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const kind = subject.startsWith("linear:") ? "linear" : "github";
    const native = `src_open_work_${kind}`;
    yield* seedSource(org, native, kind === "linear" ? "linear_app" : kind);
    let at = now - 60_000;
    return (
      type: string,
      actor: string,
      data: Record<string, unknown> = {},
      source = native
    ) => {
      at += 1000;
      return write(org, subject, type, data, source, {
        actor,
        at: new Date(at).toISOString(),
      });
    };
  });

const readAsStored = (id: string) =>
  rows<{ reason: string }>(
    sql`select reason from ledger.asks where id = ${id}`
  );

const expectCertain = (
  org: string,
  item: InboxItem,
  by: "answered" | "withdrawn"
) =>
  Effect.gen(function* () {
    const cause = item.cause;
    expect(item.stage).toBe("done");
    expect(cause).toMatchObject({ _tag: "resolved", by });
    if (cause?._tag !== "resolved") {
      throw new Error("Expected a resolved cause");
    }
    expect(cause.judged).toBeUndefined();
    const error = yield* Effect.flip(
      inbox(org, CHARLIE, (store) =>
        store.mark({ ask: item.ask, mark: "kept", keptSeq: cause.event.seq })
      )
    );
    expect(error._tag).toBe("AskNotFound");
  });

it.live(layer)("native open work", (test) => {
  test.effect(
    "a PR author sees their PR only while a reviewer's requested changes wait on them",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_open_pr";
        const emit = yield* timeline(org, pr(1));
        const reviewer = "slack:user:T1:UGRACE";
        yield* join(org, AUTHOR, personOf(CHARLIE));
        yield* join(org, REVIEWER, personOf(reviewer));
        yield* emit("github.pull_request.opened", AUTHOR, {
          pullAuthor: AUTHOR,
        });
        yield* derive(org, 0);
        yield* deriveAsks(org);
        const open = group(org, CHARLIE, "needsYou");
        expect(yield* open).toEqual([]);

        yield* emit("github.review.changes_requested", REVIEWER, {
          pullAuthor: AUTHOR,
        });
        yield* deriveAsks(org);
        const [changes] = yield* open;
        expect(changes).toMatchObject({
          reason: "pr",
          action: "changesRequested",
          asker: { actor: REVIEWER },
        });
        if (changes === undefined) {
          throw new Error("Expected changes requested");
        }
        expect(yield* readAsStored(changes.ask)).toEqual([{ reason: "pr" }]);

        yield* emit("github.pull_request.review_requested", AUTHOR, {
          requestedReviewer: REVIEWER,
        });
        yield* deriveAsks(org);
        expect(yield* group(org, reviewer, "needsYou")).toMatchObject([
          { kind: "decide", reason: "review", exit: "review" },
        ]);
        expect(yield* open).toEqual([]);
        const { item: reviewed } = yield* inbox(org, CHARLIE, (store) =>
          store.get(changes.ask)
        ).pipe(Effect.orDie);
        yield* expectCertain(org, reviewed, "answered");
      })
  );

  test.effect(
    "closing a PR clears requested changes, reopening asks nobody",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_reopened_pr";
        const emit = yield* timeline(org, pr(1));
        yield* join(org, AUTHOR, personOf(CHARLIE));
        yield* emit("github.pull_request.opened", AUTHOR, {
          pullAuthor: AUTHOR,
        });
        yield* emit("github.review.changes_requested", REVIEWER, {
          pullAuthor: AUTHOR,
        });
        yield* derive(org, 0);
        yield* deriveAsks(org);
        const open = group(org, CHARLIE, "needsYou");
        const [changes] = yield* open;
        expect(changes).toMatchObject({ action: "changesRequested" });
        if (changes === undefined) {
          throw new Error("Expected changes requested");
        }
        yield* emit("github.pull_request.closed", AUTHOR);
        expect(yield* open).toEqual([]);
        const { item } = yield* inbox(org, CHARLIE, (store) =>
          store.get(changes.ask)
        ).pipe(Effect.orDie);
        expect(item).toMatchObject({
          stage: "done",
          cause: {
            _tag: "resolved",
            by: "withdrawn",
            event: { type: "github.pull_request.closed" },
          },
        });

        yield* emit("github.pull_request.reopened", AUTHOR, {
          pullAuthor: AUTHOR,
        });
        yield* deriveAsks(org);
        expect(
          (yield* open).filter((reopened) => reopened.ask !== changes.ask)
        ).toEqual([]);
      })
  );

  test.effect(
    "migration 0054 closes stored own open PR asks and keeps requested changes",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_close_own_open_prs";
        const emit = yield* timeline(org, pr(1));
        yield* join(org, AUTHOR, personOf(CHARLIE));
        yield* emit("github.pull_request.opened", AUTHOR, {
          pullAuthor: AUTHOR,
        });
        yield* emit("github.review.changes_requested", REVIEWER, {
          pullAuthor: AUTHOR,
        });
        yield* derive(org, 0);
        yield* deriveAsks(org);
        const [opened] = yield* rows<{ id: string }>(
          sql`select id from ledger.events where org_id = ${org} and type = 'github.pull_request.opened'`
        );
        if (opened === undefined) {
          throw new Error("Expected the opened event");
        }
        yield* ask(org, {
          id: askId(1),
          root: pr(1),
          addressee: AUTHOR,
          asker: AUTHOR,
          kind: "decide",
          reason: "pr",
          event: opened.id,
        });
        const current = rows(
          sql`select reason from ledger.asks where org_id = ${org} and id = ${askId(1)} and until_seq is null`
        );
        expect(yield* current).toEqual([{ reason: "pr" }]);

        const migration = yield* Effect.promise(() =>
          Bun.file(
            new URL(
              "../../drizzle-ledger/0054_inbox_close_own_open_prs.sql",
              import.meta.url
            )
          ).text()
        );
        yield* execute(sql.raw(migration));
        yield* execute(sql.raw(migration));

        expect(yield* current).toEqual([]);
        expect(yield* group(org, CHARLIE, "needsYou")).toMatchObject([
          { reason: "pr", action: "changesRequested" },
        ]);
      })
  );

  test.effect(
    "re-requesting one reviewer preserves the other reviewer's changes",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_multiple_reviewers";
        const second = "github:user:lin";
        const emit = yield* timeline(org, pr(1));
        yield* join(org, AUTHOR, personOf(CHARLIE));
        yield* emit("github.pull_request.opened", AUTHOR, {
          pullAuthor: AUTHOR,
        });
        yield* derive(org, 0);
        for (const reviewer of [REVIEWER, second]) {
          yield* emit("github.review.changes_requested", reviewer, {
            pullAuthor: AUTHOR,
          });
        }
        yield* deriveAsks(org);
        const open = group(org, CHARLIE, "needsYou");
        expect(yield* open).toMatchObject([
          { action: "changesRequested", asker: { actor: second } },
        ]);

        yield* emit("github.pull_request.review_requested", AUTHOR, {
          requestedReviewer: second,
        });
        expect(yield* open).toMatchObject([
          { action: "changesRequested", asker: { actor: REVIEWER } },
        ]);
        yield* emit("github.pull_request.review_requested", AUTHOR, {
          requestedReviewer: REVIEWER,
        });
        expect(yield* open).toEqual([]);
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
        const [assigned] = yield* group(org, CHARLIE, "needsYou");
        expect(assigned).toMatchObject({
          reason: "issue",
          action: "urgentIssue",
        });
        if (assigned === undefined) {
          throw new Error("Expected the assigned issue");
        }
        expect(yield* readAsStored(assigned.ask)).toEqual([
          { reason: "issue" },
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
        const { item: reassigned } = yield* inbox(org, CHARLIE, (store) =>
          store.get(assigned.ask)
        ).pipe(Effect.orDie);
        yield* expectCertain(org, reassigned, "withdrawn");
        expect(yield* group(org, otherViewer, "needsYou")).toMatchObject([
          { action: "urgentIssue" },
        ]);

        const canceled = {
          ...urgent,
          assigneeId: "u2",
          stateType: "canceled",
        };
        yield* emit("linear.issue.moved", ASSIGNEE, canceled, "src_generic");
        yield* derive(org, 0);
        yield* deriveAsks(org);
        expect(yield* group(org, otherViewer, "needsYou")).toMatchObject([
          { action: "urgentIssue" },
        ]);

        yield* emit("linear.issue.moved", ASSIGNEE, canceled);
        yield* derive(org, 0);
        yield* deriveAsks(org);
        expect(yield* group(org, otherViewer, "needsYou")).toEqual([]);
        expect(yield* group(org, otherViewer, "done")).toMatchObject([
          { cause: { _tag: "finished", news: "wontShip" } },
        ]);

        const reopened = { ...canceled, stateType: "unstarted" };
        yield* emit("linear.issue.moved", ASSIGNEE, reopened, "src_generic");
        yield* derive(org, 0);
        yield* deriveAsks(org);
        expect(yield* group(org, otherViewer, "needsYou")).toEqual([]);

        yield* emit("linear.issue.moved", ASSIGNEE, reopened);
        yield* derive(org, 0);
        yield* deriveAsks(org);
        expect(yield* group(org, otherViewer, "needsYou")).toMatchObject([
          { action: "urgentIssue" },
        ]);
      })
  );
  test.effect("someone else's ask on your own open PR still reaches you", () =>
    Effect.gen(function* () {
      const org = "org_inbox_open_pr_with_ask";
      const subject = pr(1);
      const emit = yield* timeline(org, subject);
      yield* join(org, CHARLIE);
      yield* join(org, AUTHOR, personOf(CHARLIE));
      yield* emit("github.pull_request.opened", AUTHOR, {
        pullAuthor: AUTHOR,
      });
      yield* derive(org, 0);
      yield* deriveAsks(org);
      expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);

      const event = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: subject, event });

      expect(yield* group(org, CHARLIE, "needsYou")).toMatchObject([
        { ask: askId(1), kind: "reply", reason: "mention" },
      ]);
    })
  );
});
