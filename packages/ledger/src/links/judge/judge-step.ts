import { Effect, Option } from "effect";
import { Directory } from "../../api/directory";
import { LedgerDatabase } from "../../db/ledger-database";
import type { StoreUnavailable } from "../../schema/errors";
import type { LinkAssertion } from "../../schema/link";
import type { EventRow } from "../../store/event-columns";
import type { LinkEvent } from "../extract/link-event";
import { CurrentLinkModel } from "../model/link-model-live";
import { judgeOutcome, severalFact, shortlistFact } from "./judge-outcome";
import { packed } from "./judge-prompt";
import { judgedAssertions } from "./judged-assertions";
import { judgeable, judgedLinks, judgedPair } from "./judged-links";
import { type Asked, pairKey, standingGone } from "./judged-pairs";
import { LinkJudge } from "./link-judge";
import { shortlist } from "./shortlist";
import { actorNames } from "./store/actor-names";
import { poolEvents } from "./store/pool-events";
import {
  signalScope,
  signalSubjects,
  subjectsOf,
} from "./store/signal-subjects";
import { docOf, isJudged } from "./work-doc";
import { docsOf, statedNames } from "./work-docs";

const DAY = 86_400_000;
const BEFORE = 21 * DAY;
const AFTER = 7 * DAY;
const POOL = 1500;
const SHORTLIST = 6;

export type Opener = (
  rows: readonly EventRow[]
) => Effect.Effect<LinkEvent[], StoreUnavailable>;

interface Pair {
  readonly from: string;
  readonly to: string;
}

export interface Judged {
  readonly asked?: Asked;
  readonly failed?: string;
  readonly links: readonly LinkAssertion[];
}

const NONE: Judged = { links: [] };

const failed = (reason: string): Judged => ({ links: [], failed: reason });

export const makeJudgeStep = Effect.gen(function* () {
  const judge = yield* LinkJudge;
  const db = yield* LedgerDatabase;
  const directory = yield* Directory;
  const { model } = yield* CurrentLinkModel;

  return (
    job: {
      readonly orgId: string;
      readonly root: string;
      readonly linkerVersion: string;
    },
    events: readonly LinkEvent[],
    {
      cited,
      standing: readStanding,
      open,
    }: {
      readonly cited: ReadonlySet<string>;
      readonly open: Opener;
      readonly standing: Effect.Effect<readonly Pair[], StoreUnavailable>;
    }
  ) => {
    const times = events.map((event) => event.occurredAt.epochMillis);
    if (times.length === 0 || !isJudged(job.root)) {
      return Effect.succeed(NONE);
    }
    return Option.match(judge, {
      onNone: () => Effect.as(judgeOutcome("off"), NONE),
      onSome: (jev) =>
        Effect.gen(function* () {
          const window = {
            from: new Date(Math.min(...times) - BEFORE),
            to: new Date(Math.max(...times) + AFTER),
          };
          const standing = yield* readStanding;
          const kept = new Set(standing.map(({ to }) => to));
          const linked = yield* signalSubjects(
            db,
            job.orgId,
            model.signals,
            signalScope(events)
          );
          const pool = yield* Effect.flatMap(
            poolEvents(
              db,
              job.orgId,
              {
                ...window,
                subjects: new Set([...kept, ...subjectsOf(linked)]),
              },
              POOL
            ),
            open
          );
          const names = yield* actorNames(
            db,
            directory,
            job.orgId,
            statedNames([...events, ...pool])
          );
          const source = docOf(job.root, events, names);
          if (source === undefined) {
            yield* judgeOutcome("no_source");
            return NONE;
          }
          const candidates = docsOf(pool, names).filter(
            (doc) => doc.subject !== source.subject && judgeable(source, doc)
          );
          const { ranked, best } = shortlist(source, candidates, {
            cited,
            kept,
            linked,
            signals: model.signals,
            size: SHORTLIST,
          });
          const sizes = {
            pool: pool.length,
            candidates: candidates.length,
            shortlisted: ranked.length,
          };
          const asked: Asked = {
            decider: source.firstEvent,
            asked: new Set(
              ranked
                .flatMap(({ doc }) => judgedPair(source, doc) ?? [])
                .map(pairKey)
            ),
            gone: standingGone(
              standing,
              new Set(candidates.map(({ subject }) => subject))
            ),
          };
          if (ranked.length === 0) {
            yield* judgeOutcome("no_candidates", {
              ...sizes,
              ...(best === undefined
                ? {}
                : { best: Math.round(best * 1000) / 1000 }),
            });
            return { asked, links: [] } satisfies Judged;
          }
          const prompt = packed(source, ranked);
          const decision = yield* jev.decide(
            prompt.state,
            prompt.questions,
            job.orgId
          );
          const answers = new Map(
            [...prompt.targets].map(([name, doc]) => [
              doc,
              decision.answers[name] ?? 0,
            ])
          );
          const links = judgedLinks(source, answers, {
            cited,
            several: (doc) =>
              decision.answers[prompt.several.get(doc) ?? ""] ?? 0,
          });
          yield* judgeOutcome("called", {
            ...sizes,
            linked: links.length,
            top: Math.round(Math.max(0, ...answers.values()) * 1000) / 1000,
            shortlist: shortlistFact(ranked, answers),
            ...severalFact(prompt.several.get(source), decision.answers),
            model: decision.model,
          });
          return {
            asked,
            links: yield* judgedAssertions(model, links, job.linkerVersion),
          } satisfies Judged;
        }).pipe(
          Effect.catchTags({
            JevError: ({ reason }) =>
              Effect.as(judgeOutcome("failed", { reason }), failed(reason)),
            MeterUnavailable: () =>
              Effect.as(judgeOutcome("unmetered"), failed("meter unavailable")),
          }),
          Effect.tapErrorTag("SafeguardReached", () =>
            judgeOutcome("safeguard")
          ),
          Effect.annotateLogs({ orgId: job.orgId, root: job.root }),
          Effect.withSpan("JudgeStep.judge")
        ),
    });
  };
});
