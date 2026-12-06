import { Effect, Layer, Option, Schema, Struct } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import type { LedgerEvent } from "../../../schema/ledger-event";
import type { EventRow } from "../../../store/event-columns";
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
import { makeJudgeStep } from "../../judge/judge-step";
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
    const judgeStep = yield* makeJudgeStep;

    const openFor = (orgId: string) => (rows: readonly EventRow[]) =>
      forOrg(
        "open",
        orgId
      )(openEvents(rows, "detailed")).pipe(
        Effect.map((opened) =>
          opened.flatMap(({ event }) => Option.toArray(linkEventOf(event)))
        )
      );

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
        return yield* openFor(job.orgId)(rows);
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
        const found = extractThread(model, events, lookup);
        const extracted = yield* Effect.forEach(found, (link) =>
          assertionOf(link, job.linkerVersion).pipe(Effect.option)
        ).pipe(Effect.map((decoded) => decoded.flatMap(Option.toArray)));
        const judged = yield* judgeStep(
          job,
          events,
          new Set(found.map((link) => link.to)),
          openFor(job.orgId)
        ).pipe(
          Effect.map((links) => ({ links, skipped: null })),
          Effect.catchTag("SafeguardReached", () =>
            Effect.succeed({ links: [], skipped: "safeguard" as const })
          )
        );
        const assertions = [...extracted, ...judged.links];
        const doneSeq = yield* storeCall(() =>
          seqWrite(db, job.orgId, async (tx, floor) => {
            if (!(await lockLeased(tx, job, token))) {
              return { seq: 0, result: floor };
            }
            const { seq } = await appendLinksTx(tx, job.orgId, assertions);
            const done = Math.max(seq, floor);
            await settleJob(tx, job, token, done, judged.skipped);
            return { seq, result: done };
          })
        );
        return { _tag: "done", doneSeq } satisfies Settled;
      }).pipe(Effect.withSpan("ExtractLinks.handle"));

    return LinkJobHandler.of({ handle });
  })
);
