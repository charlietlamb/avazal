import { Effect, Option, Schema } from "effect";
import { Directory } from "../../api/directory";
import { LedgerDatabase } from "../../db/ledger-database";
import type { StoreUnavailable } from "../../schema/errors";
import { LinkAssertion } from "../../schema/link";
import type { EventRow } from "../../store/event-columns";
import type { LinkEvent } from "../extract/link-event";
import { textAt } from "../extract/link-event";
import { CurrentLinkModel } from "../model/link-model-live";
import { trusted } from "../model/trust";
import { packed } from "./judge-prompt";
import { judgeable, judgedLinks } from "./judged-links";
import { LinkJudge } from "./link-judge";
import { shortlist } from "./shortlist";
import { actorNames } from "./store/actor-names";
import { poolEvents } from "./store/pool-events";
import { type ActorNamesInput, docsOf, threadDoc } from "./work-docs";

const DAY = 86_400_000;
const BEFORE = 21 * DAY;
const AFTER = 7 * DAY;
const POOL = 1500;
const SHORTLIST = 6;

const CUED = "judge-cued";
const CUED_JOIN = 0.5;
const JOIN = 0.85;

export type Opener = (
  rows: readonly EventRow[]
) => Effect.Effect<LinkEvent[], StoreUnavailable>;

const statedNames = (events: readonly LinkEvent[]): ActorNamesInput =>
  new Map(
    events.flatMap((event) => {
      const name =
        textAt(event, "data.actorName") ?? textAt(event, "data.authorName");
      return event.actor && name ? [[event.actor, name] as const] : [];
    })
  );

export const makeJudgeStep = Effect.gen(function* () {
  const judge = yield* LinkJudge;
  const db = yield* LedgerDatabase;
  const directory = yield* Directory;
  const { model } = yield* CurrentLinkModel;

  const tierOf = (method: string, confidence: number) => {
    const rule = model.rules.find((row) => row.method === method);
    const bar = method === CUED ? CUED_JOIN : JOIN;
    return (rule && trusted(model, rule)) || confidence >= bar
      ? "auto"
      : "inferred";
  };

  return (
    job: {
      readonly orgId: string;
      readonly root: string;
      readonly linkerVersion: string;
    },
    events: readonly LinkEvent[],
    cited: ReadonlySet<string>,
    open: Opener
  ) =>
    Option.match(judge, {
      onNone: () => Effect.succeed<LinkAssertion[]>([]),
      onSome: (jev) =>
        Effect.gen(function* () {
          const times = events.map((event) => event.occurredAt.epochMillis);
          if (times.length === 0) {
            return [];
          }
          const window = {
            from: new Date(Math.min(...times) - BEFORE),
            to: new Date(Math.max(...times) + AFTER),
          };
          const pool = yield* Effect.flatMap(
            poolEvents(db, job.orgId, window, POOL),
            open
          );
          const names = yield* actorNames(
            db,
            directory,
            job.orgId,
            statedNames([...events, ...pool])
          );
          const source = threadDoc(job.root, events, names);
          if (source === undefined) {
            yield* Effect.logInfo("ledger judge skipped", {
              kind: "no source",
            });
            return [];
          }
          const candidates = docsOf(pool, names).filter(
            (doc) => doc.subject !== source.subject && judgeable(source, doc)
          );
          const ranked = shortlist(source, candidates, cited, SHORTLIST);
          yield* Effect.logInfo("ledger judge shortlist", {
            pool: pool.length,
            candidates: candidates.length,
            shortlisted: ranked.length,
          });
          if (ranked.length === 0) {
            return [];
          }
          const prompt = packed(source, ranked);
          const decision = yield* jev.decide(prompt.state, prompt.questions);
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
          yield* Effect.logInfo("ledger judged", {
            candidates: ranked.length,
            linked: links.length,
            model: decision.model,
          });
          return yield* Effect.forEach(links, (link) =>
            Schema.decodeUnknown(LinkAssertion)({
              from: link.from,
              to: link.to,
              rel: link.rel,
              op: "assert",
              tier: tierOf(link.method, link.confidence),
              confidence: link.confidence,
              method: link.method,
              linkerVersion: job.linkerVersion,
              evidence: link.evidence.map((eventId) => ({ eventId })),
            }).pipe(Effect.option)
          ).pipe(Effect.map((decoded) => decoded.flatMap(Option.toArray)));
        }).pipe(
          Effect.catchTag("JudgeError", (error) =>
            Effect.as(
              Effect.logWarning("ledger judge failed", error.reason),
              []
            )
          ),
          Effect.annotateLogs({ orgId: job.orgId, root: job.root }),
          Effect.withSpan("JudgeStep.judge")
        ),
    });
});
