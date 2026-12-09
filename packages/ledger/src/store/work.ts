import { Effect, Option, Schema } from "effect";
import { waitingRows } from "../inbox/store/waiting-repository";
import { WorkNotFound } from "../schema/errors";
import { type WorkQuery, WorkView } from "../schema/work-get";
import { openEvents } from "./event-reader";
import type { LedgerDb } from "./ledger-db";
import { currentHeadlineOf } from "./work-headline";
import {
  findWork,
  pendingJudgements,
  type WorkScope,
  workMembers,
} from "./work-repository";
import { itemOf } from "./work-row";
import { workEvents, workLinks } from "./work-trail-repository";

const decodeView = Schema.decodeUnknown(WorkView);

const notFound = (ref: string) =>
  new WorkNotFound({
    ref,
    hint: "Pass an event id, subject or work id this organization can see",
  });

export const makeWork =
  (db: LedgerDb) =>
  (scope: WorkScope, { ref, format, skip }: WorkQuery) =>
    Effect.gen(function* () {
      const item = yield* Effect.flatMap(findWork(db, scope, ref), (found) =>
        Option.match(found, {
          onNone: () => Effect.fail(notFound(ref)),
          onSome: Effect.succeed,
        })
      );
      const headline = yield* currentHeadlineOf(db, scope, item);
      const members = yield* workMembers(db, scope, item.id);
      const subjects = [...new Set(members.map((member) => member.subject))];
      const [events, links, pending, waiting] = yield* Effect.all(
        [
          workEvents(db, scope, subjects, { skip, anchor: item.anchor }),
          workLinks(db, scope, subjects),
          pendingJudgements(db, scope, subjects),
          waitingRows(db, scope, subjects),
        ],
        { concurrency: "unbounded" }
      );
      const opened = yield* openEvents(events.rows, format);
      const view = yield* decodeView({
        asOfSeq: scope.asOfSeq,
        item: itemOf(item),
        ...headline,
        members,
        events: [],
        eventCount: events.total,
        links: links.filter((link) => link.tier !== "inferred"),
        suggestions: links.filter((link) => link.tier === "inferred"),
        pendingJudgements: pending,
        waiting: [],
      }).pipe(Effect.orDie);
      return { ...view, events: opened.map(({ event }) => event), waiting };
    });
