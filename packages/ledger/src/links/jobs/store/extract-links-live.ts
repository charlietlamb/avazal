import { Effect, Layer, Option, Schema, Struct } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import type { LedgerEvent } from "../../../schema/ledger-event";
import { openEvents } from "../../../store/event-reader";
import { storeCall } from "../../../store/store-call";
import { makeStoreMethods } from "../../../store/store-methods";
import { seqWrite } from "../../../store/watermark";
import { assertionOf } from "../../extract/assertion";
import {
  extractThread,
  referencedSubjects,
} from "../../extract/extract-thread";
import type { LinkEvent } from "../../extract/link-event";
import { CurrentLinkModel } from "../../model/link-model-live";
import { Name } from "../../model/rows";
import { appendLinksTx } from "../../store/link-repository";
import type { LinkJob, Settled } from "../link-job";
import { LinkJobHandler } from "../link-job-handler";
import { lockLeased, settleJob } from "./job-repository";
import { firstSeen, threadEvents, threadMembers } from "./thread-events";

const MAX_MEMBERS = 500;
const MAX_EVENTS = 2000;

const isName = Schema.is(Name);

const linkEventOf = (event: LedgerEvent): Option.Option<LinkEvent> => {
  const producer = event.subject.split(":", 1)[0] ?? "";
  return isName(producer)
    ? Option.some({
        ...Struct.pick(
          event,
          "id",
          "subject",
          "type",
          "occurredAt",
          "actor",
          "title",
          "text",
          "data",
          "refs"
        ),
        producer,
      })
    : Option.none();
};

export const ExtractLinksLive = Layer.effect(
  LinkJobHandler,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const { forOrg } = yield* makeStoreMethods("ExtractLinks");
    const { model } = yield* CurrentLinkModel;

    const eventsOf = (job: LinkJob) =>
      Effect.gen(function* () {
        const members = yield* threadMembers(
          db,
          job.orgId,
          job.root,
          MAX_MEMBERS
        );
        const rows = yield* threadEvents(
          db,
          job.orgId,
          members.map(({ subject }) => subject),
          MAX_EVENTS
        );
        const opened = yield* forOrg(
          "open",
          job.orgId
        )(openEvents(rows, "detailed"));
        return opened.flatMap(({ event }) =>
          Option.toArray(linkEventOf(event))
        );
      });

    const lookupOf = (orgId: string, events: readonly LinkEvent[]) =>
      Effect.map(
        firstSeen(db, orgId, referencedSubjects(model, events)),
        (rows) => {
          const seen = new Map(rows.map(({ subject, at }) => [subject, at]));
          return { firstSeen: (subject: string) => seen.get(subject) };
        }
      );

    const handle = (job: LinkJob, token: string) =>
      Effect.gen(function* () {
        const events = yield* eventsOf(job);
        const lookup = yield* lookupOf(job.orgId, events);
        const assertions = yield* Effect.forEach(
          extractThread(model, events, lookup),
          (found) => assertionOf(found, job.linkerVersion).pipe(Effect.option)
        ).pipe(Effect.map((decoded) => decoded.flatMap(Option.toArray)));
        const doneSeq = yield* storeCall(() =>
          seqWrite(db, job.orgId, async (tx, floor) => {
            if (!(await lockLeased(tx, job, token))) {
              return { seq: 0, result: floor };
            }
            const { seq } = await appendLinksTx(tx, job.orgId, assertions);
            const done = Math.max(seq, floor);
            await settleJob(tx, job, token, done);
            return { seq, result: done };
          })
        );
        return { _tag: "done", doneSeq } satisfies Settled;
      }).pipe(Effect.withSpan("ExtractLinks.handle"));

    return LinkJobHandler.of({ handle });
  })
);
