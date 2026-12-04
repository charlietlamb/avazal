import { Effect, Option, Schema } from "effect";
import { WorkNotFound } from "../schema/errors";
import { WorkView } from "../schema/work-get";
import { openEvents } from "./event-reader";
import type { LedgerDb } from "./ledger-db";
import {
  findWork,
  pendingJudgements,
  type WorkScope,
  workEvents,
  workLinks,
  workMembers,
} from "./work-repository";

const decodeView = Schema.decodeUnknown(WorkView);

const notFound = (ref: string) =>
  new WorkNotFound({
    ref,
    hint: "Pass an event id, subject or work id this organization can see",
  });

export const makeWork = (db: LedgerDb) => (scope: WorkScope, ref: string) =>
  Effect.gen(function* () {
    const item = yield* Effect.flatMap(findWork(db, scope, ref), (found) =>
      Option.match(found, {
        onNone: () => Effect.fail(notFound(ref)),
        onSome: Effect.succeed,
      })
    );
    const members = yield* workMembers(db, scope, item.id);
    const subjects = [...new Set(members.map((member) => member.subject))];
    const [events, links, pending] = yield* Effect.all(
      [
        workEvents(db, scope, subjects),
        workLinks(db, scope, subjects),
        pendingJudgements(db, scope, subjects),
      ],
      { concurrency: "unbounded" }
    );
    const opened = yield* openEvents(events.rows, "concise");
    const view = yield* decodeView({
      asOfSeq: scope.asOfSeq,
      item: {
        id: item.id,
        state: item.state,
        anchor: item.anchor,
        mergedInto: item.merged_into,
        openedAt: item.opened_at.toISOString(),
        lastAt: item.last_at.toISOString(),
      },
      members,
      events: [],
      eventCount: events.total,
      links: links.filter((link) => link.tier !== "inferred"),
      suggestions: links.filter((link) => link.tier === "inferred"),
      pendingJudgements: pending,
    }).pipe(Effect.orDie);
    return { ...view, events: opened.map(({ event }) => event) };
  });
