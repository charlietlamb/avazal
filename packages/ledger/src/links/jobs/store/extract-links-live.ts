import { Effect, Layer, Option } from "effect";
import { now } from "../../../db/lease-clock";
import { LedgerDatabase } from "../../../db/ledger-database";
import { IntakeLimits } from "../../../intake/intake-limits";
import { storeCall } from "../../../store/store-call";
import { readWatermark, seqWrite } from "../../../store/watermark";
import { assertionOf } from "../../extract/assertion";
import {
  extractThread,
  referencedSubjects,
} from "../../extract/extract-thread";
import { linearWorkspaceOf } from "../../extract/linear-workspace";
import {
  createdOf,
  currentVersions,
  deletedSubjects,
  type LinkEvent,
} from "../../extract/link-event";
import { keyspaceOf, type Lookup } from "../../extract/resolve";
import { type Judged, makeJudgeStep } from "../../judge/judge-step";
import { CurrentLinkModel } from "../../model/link-model-live";
import { subjectPatterns } from "../../model/roles";
import { appendLinksTx } from "../../store/link-repository";
import type { LinkJob, Settled } from "../link-job";
import { LinkJobHandler } from "../link-job-handler";
import { settlementOf } from "../settlement";
import { lockLeased, settleJob } from "./job-repository";
import { makeLinkOpener } from "./link-opener";
import {
  judgedStanding,
  type Reading,
  scopeOf,
  settledLinks,
} from "./standing-links";
import {
  firstEvents,
  keyedEvents,
  nearbyEvents,
  seenScopes,
  subjectEventIds,
  threadEvents,
  threadMembers,
} from "./thread-events";

const MAX_MEMBERS = 500;
const MAX_EVENTS = 2000;
const MAX_NEARBY = 50;
const MAX_KEYED = 500;

export const ExtractLinksLive = Layer.effect(
  LinkJobHandler,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const { open: openFor } = yield* makeLinkOpener("ExtractLinks");
    const { model } = yield* CurrentLinkModel;
    const judgeStep = yield* makeJudgeStep;
    const { maxAttempts } = yield* IntakeLimits;
    const withinOf = (name: string | undefined) =>
      model.keys.find((key) => key.name === name)?.within ?? 0;
    const window = Math.max(
      0,
      ...model.keys.map((key) => withinOf(key.name) + withinOf(key.after))
    );
    const joinable = subjectPatterns(
      model,
      model.keys
        .filter((key) => key.within === undefined)
        .flatMap((key) => [key.owner, ...key.from])
    );

    const contextOf = (orgId: string, events: readonly LinkEvent[]) => {
      const subjects = [...new Set(events.map(({ subject }) => subject))];
      return Effect.all([
        window === 0
          ? Effect.succeed([])
          : nearbyEvents(db, orgId, subjects, window, MAX_NEARBY),
        keyedEvents(db, orgId, subjects, joinable, MAX_KEYED),
      ]).pipe(
        Effect.map((found) => [
          ...new Map(found.flat().map((row) => [row.id, row])).values(),
        ]),
        Effect.flatMap(openFor(orgId)),
        Effect.map(currentVersions)
      );
    };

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
        const deleted = [...deletedSubjects(events)];
        const erased =
          deleted.length === 0
            ? []
            : yield* subjectEventIds(db, job.orgId, deleted);
        return {
          events,
          erased: erased.map(({ id }) => id),
          snapshot,
          complete: members.length < MAX_MEMBERS && rows.length < MAX_EVENTS,
        } satisfies Reading;
      });

    const lookupOf = (orgId: string, events: readonly LinkEvent[]) => {
      const subjects = referencedSubjects(model, events);
      return Effect.all([
        firstEvents(db, orgId, subjects).pipe(Effect.flatMap(openFor(orgId))),
        seenScopes(db, orgId, [
          ...new Set(subjects.flatMap((subject) => keyspaceOf(subject) ?? [])),
        ]),
      ]).pipe(
        Effect.map(([first, scopes]): Lookup => {
          const seen = new Map<string, number>(
            first.map((event) => [event.subject, createdOf(event)])
          );
          const workspaces = new Map<string, string | undefined>(
            first.map((event) => [event.subject, linearWorkspaceOf(event)])
          );
          const known = new Set(scopes.map(({ scope }) => scope));
          return {
            firstSeen: (subject) => seen.get(subject),
            linearWorkspace: (subject) => workspaces.get(subject),
            keyspaceSeen: (subject) => known.has(keyspaceOf(subject) ?? ""),
          };
        })
      );
    };

    const handle = (job: LinkJob, token: string) =>
      Effect.gen(function* () {
        const reading = yield* readingOf(job);
        const { events } = reading;
        const current = currentVersions(events);
        const lookup = yield* lookupOf(job.orgId, current);
        const context = yield* contextOf(job.orgId, current);
        const found = extractThread(model, current, lookup, context);
        const extracted = yield* Effect.forEach(found.links, (link) =>
          assertionOf(link, job.linkerVersion).pipe(Effect.option)
        ).pipe(Effect.map((decoded) => decoded.flatMap(Option.toArray)));
        const judged: Judged & { readonly skipped: boolean } = yield* judgeStep(
          job,
          events,
          {
            cited: found.cited,
            standing: judgedStanding(db, job.orgId, reading),
            open: openFor(job.orgId),
          }
        ).pipe(
          Effect.map((result) => ({ ...result, skipped: false })),
          Effect.catchTag("SafeguardReached", () =>
            Effect.succeed({ links: [], skipped: true })
          )
        );
        const at = yield* now;
        const doneSeq = yield* storeCall(() =>
          seqWrite(db, job.orgId, async (tx, floor) => {
            const attempts = await lockLeased(tx, job, token);
            if (attempts === undefined) {
              return { seq: 0, result: floor };
            }
            const { seq } = await appendLinksTx(
              tx,
              job.orgId,
              await settledLinks(
                tx,
                job,
                scopeOf(job, reading),
                [...extracted, ...judged.links],
                judged.asked
              )
            );
            const done = Math.max(seq, floor);
            await settleJob(
              tx,
              job,
              token,
              done,
              settlementOf(judged, { attempts, maxAttempts, now: at })
            );
            return { seq, result: done };
          })
        );
        return { _tag: "done", doneSeq } satisfies Settled;
      }).pipe(Effect.withSpan("ExtractLinks.handle"));

    return LinkJobHandler.of({ handle });
  })
);
