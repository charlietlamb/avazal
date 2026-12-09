import { Listener } from "@avazal/db-client/listener";
import { parseSearchQuery } from "@avazal/search/search/query";
import { normalise } from "@avazal/search/search/text";
import { Effect, Layer, Option, Ref } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import { OrganizationId } from "../../../schema/ids";
import { searchMatch } from "../../../store/search-keys";
import { followTail } from "../../../store/tail-follower";
import { watermarks } from "../../../work/store/cursor-repository";
import { referencedSubjects } from "../../extract/extract-thread";
import { CurrentLinkModel, LinkModelLive } from "../../model/link-model-live";
import { roleOf } from "../../model/roles";
import { LinkJobs } from "../link-jobs";
import { LinkMarker } from "../link-marker";
import { makeLinkOpener } from "./link-opener";
import {
  changedSubjects,
  citingEvents,
  linearCiters,
  markedSeq,
  saveMark,
} from "./mark-repository";
import { multipleLinearSources } from "./thread-events";

const BATCH = 500;
const MAX_CITERS = 200;
const CITING_CONCURRENCY = 4;
const TAIL = /[:/]/u;

const isWork = (subject: string) => subject.startsWith("work:");

export const LinkMarkerLive = Layer.effect(
  LinkMarker,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const jobs = yield* LinkJobs;
    const { model } = yield* CurrentLinkModel;
    const { forOrg, open } = yield* makeLinkOpener("LinkMarker");
    const reached = yield* Ref.make<ReadonlyMap<string, number>>(new Map());

    const citersOf = (orgId: string, after: number, subject: string) =>
      forOrg(
        "citers",
        orgId
      )(
        Effect.flatMap(
          searchMatch(
            orgId,
            parseSearchQuery(
              normalise(subject.split(TAIL).at(-1) ?? "").join(" ")
            )
          ),
          (terms) =>
            citingEvents(db, orgId, { subject, after }, terms, MAX_CITERS)
        )
      ).pipe(
        Effect.flatMap(open(orgId)),
        Effect.map((events) =>
          events
            .filter((event) =>
              referencedSubjects(model, [event]).includes(subject)
            )
            .map((event) => event.subject)
        )
      );

    const step = (orgId: string, after: number, upTo: number) =>
      Effect.gen(function* () {
        const changed = yield* changedSubjects(db, orgId, after, upTo, BATCH);
        const touched = [
          ...new Set(changed.map(({ subject }) => subject)),
        ].filter((subject) => !isWork(subject));
        const citers = yield* Effect.forEach(
          touched.filter((subject) => roleOf(model, subject)?.anchor),
          (subject) => citersOf(orgId, after, subject),
          { concurrency: CITING_CONCURRENCY }
        );
        const linear = touched.filter((subject) =>
          subject.startsWith("linear:")
        );
        const linked =
          linear.length === 0
            ? []
            : yield* Effect.flatMap(
                multipleLinearSources(db, orgId),
                (multiple) => linearCiters(db, orgId, linear, multiple)
              );
        const subjects = [
          ...new Set([
            ...touched,
            ...citers.flat(),
            ...linked.map(({ subject }) => subject),
          ]),
        ];
        if (subjects.length > 0) {
          yield* jobs.markDirty(OrganizationId.make(orgId), subjects);
        }
        const next =
          changed.length < BATCH ? upTo : (changed.at(-1)?.seq ?? upTo);
        yield* saveMark(db, orgId, model.version, next);
        yield* Ref.update(reached, (seqs) => new Map(seqs).set(orgId, next));
        return next;
      });

    const follow = (orgId: string, watermark: number) =>
      Ref.get(reached).pipe(
        Effect.flatMap((seqs) =>
          markedSeq(db, orgId, model.version, seqs.get(orgId) ?? 0)
        ),
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.logInfo("a newer linker holds the link mark"),
            onSome: (after) =>
              Effect.iterate(after, {
                while: (at) => at < watermark,
                body: (at) => step(orgId, at, watermark),
              }),
          })
        ),
        Effect.catchAll((error) =>
          Effect.logWarning("link marking failed", error)
        ),
        Effect.annotateLogs({ orgId })
      );

    const catchUp = Effect.flatMap(watermarks(db), (rows) =>
      Effect.forEach(rows, ({ orgId, seq }) => follow(orgId, seq), {
        discard: true,
      })
    ).pipe(Effect.withSpan("LinkMarker.catchUp"));

    const run = followTail(
      listener,
      catchUp,
      "link marking catch-up failed"
    ).pipe(Effect.withSpan("LinkMarker.run"));

    return LinkMarker.of({ catchUp, run });
  })
).pipe(Layer.provide(LinkModelLive));

export const LinkMarkerWorkersLive = Layer.scopedDiscard(
  Effect.flatMap(LinkMarker, (marker) => Effect.forkScoped(marker.run))
);
