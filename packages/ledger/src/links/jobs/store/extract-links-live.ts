import { Effect, Layer, Option } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import { storeCall } from "../../../store/store-call";
import { readWatermark, seqWrite } from "../../../store/watermark";
import { assertionOf } from "../../extract/assertion";
import {
  extractThread,
  referencedSubjects,
} from "../../extract/extract-thread";
import { currentVersions, type LinkEvent } from "../../extract/link-event";
import { type Judged, makeJudgeStep } from "../../judge/judge-step";
import { CurrentLinkModel } from "../../model/link-model-live";
import { appendLinksTx } from "../../store/link-repository";
import type { LinkJob, Settled } from "../link-job";
import { LinkJobHandler } from "../link-job-handler";
import { lockLeased, settleJob } from "./job-repository";
import { makeLinkOpener } from "./link-opener";
import {
  judgedTargets,
  type Reading,
  scopeOf,
  vanishedLinks,
} from "./standing-links";
import { firstSeen, threadEvents, threadMembers } from "./thread-events";

const MAX_MEMBERS = 500;
const MAX_EVENTS = 2000;

export const ExtractLinksLive = Layer.effect(
  LinkJobHandler,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const { open: openFor } = yield* makeLinkOpener("ExtractLinks");
    const { model } = yield* CurrentLinkModel;
    const judgeStep = yield* makeJudgeStep;

    const readingOf = (job: LinkJob) =>
      Effect.gen(function* () {
        const snapshot = yield* readWatermark(db, job.orgId);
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
        const events = yield* openFor(job.orgId)(rows);
        return {
          events,
          snapshot,
          complete: members.length < MAX_MEMBERS && rows.length < MAX_EVENTS,
        } satisfies Reading;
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
        const reading = yield* readingOf(job);
        const { events } = reading;
        const current = currentVersions(events);
        const lookup = yield* lookupOf(job.orgId, current);
        const found = extractThread(model, current, lookup);
        const extracted = yield* Effect.forEach(found.links, (link) =>
          assertionOf(link, job.linkerVersion).pipe(Effect.option)
        ).pipe(Effect.map((decoded) => decoded.flatMap(Option.toArray)));
        const judged: Judged & { readonly skipped: "safeguard" | null } =
          yield* judgeStep(job, events, {
            cited: found.cited,
            standing: judgedTargets(db, job.orgId, reading),
            open: openFor(job.orgId),
          }).pipe(
            Effect.map((result) => ({ ...result, skipped: null })),
            Effect.catchTag("SafeguardReached", () =>
              Effect.succeed({ links: [], skipped: "safeguard" as const })
            )
          );
        const assertions = [...extracted, ...judged.links];
        const scope = scopeOf(job, reading, judged.asked);
        const doneSeq = yield* storeCall(() =>
          seqWrite(db, job.orgId, async (tx, floor) => {
            if (!(await lockLeased(tx, job, token))) {
              return { seq: 0, result: floor };
            }
            const vanished = await vanishedLinks(tx, scope, assertions);
            const { seq } = await appendLinksTx(tx, job.orgId, [
              ...assertions,
              ...vanished,
            ]);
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
