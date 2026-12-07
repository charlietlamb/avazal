import { Effect, Option } from "effect";
import { Directory } from "../../api/directory";
import { LedgerDatabase } from "../../db/ledger-database";
import type { StoreUnavailable } from "../../schema/errors";
import type { LinkAssertion } from "../../schema/link";
import type { EventRow } from "../../store/event-columns";
import type { LinkEvent } from "../extract/link-event";
import { CurrentLinkModel } from "../model/link-model-live";
import { packed } from "./judge-prompt";
import { judgedAssertions } from "./judged-assertions";
import { judgeable, judgedLinks } from "./judged-links";
import { LinkJudge } from "./link-judge";
import { askedOf, shortlist } from "./shortlist";
import { actorNames } from "./store/actor-names";
import { poolEvents } from "./store/pool-events";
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

export interface Judged {
  readonly asked?: ReadonlySet<string>;
  readonly links: readonly LinkAssertion[];
}

const NONE: Judged = { links: [] };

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
      readonly standing: Effect.Effect<ReadonlySet<string>, StoreUnavailable>;
    }
  ) =>
    Option.match(judge, {
      onNone: () => Effect.succeed(NONE),
      onSome: (jev) =>
        Effect.gen(function* () {
          const times = events.map((event) => event.occurredAt.epochMillis);
          if (times.length === 0 || !isJudged(job.root)) {
            return NONE;
          }
          const window = {
            from: new Date(Math.min(...times) - BEFORE),
            to: new Date(Math.max(...times) + AFTER),
          };
          const standing = yield* readStanding;
          const pool = yield* Effect.flatMap(
            poolEvents(db, job.orgId, { ...window, standing }, POOL),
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
            yield* Effect.logInfo("ledger judge skipped", {
              kind: "no source",
            });
            return NONE;
          }
          const candidates = docsOf(pool, names).filter(
            (doc) => doc.subject !== source.subject && judgeable(source, doc)
          );
          const { ranked, best } = shortlist(source, candidates, {
            cited,
            kept: standing,
            size: SHORTLIST,
          });
          yield* Effect.logInfo("ledger judge shortlist", {
            pool: pool.length,
            candidates: candidates.length,
            shortlisted: ranked.length,
            ...(ranked.length === 0 && best !== undefined
              ? { best: Math.round(best * 1000) / 1000 }
              : {}),
          });
          const asked = askedOf(ranked, standing, candidates);
          if (ranked.length === 0) {
            return { asked, links: [] } satisfies Judged;
          }
          const prompt = packed(source, ranked);
          const decision = yield* jev.decide(
            prompt.state,
            prompt.questions,
            job.orgId
          );
          const links = judgedLinks(
            source,
            new Map(
              [...prompt.targets].map(([name, doc]) => [
                doc,
                decision.answers[name] ?? 0,
              ])
            ),
            {
              cited,
              several: (doc) =>
                decision.answers[prompt.several.get(doc) ?? ""] ?? 0,
            }
          );
          yield* Effect.logInfo("ledger judged", {
            candidates: ranked.length,
            linked: links.length,
            model: decision.model,
          });
          return {
            asked,
            links: yield* judgedAssertions(model, links, job.linkerVersion),
          } satisfies Judged;
        }).pipe(
          Effect.catchTags({
            JevError: (error) =>
              Effect.as(
                Effect.logWarning("ledger judge failed", error.reason),
                NONE
              ),
            MeterUnavailable: () =>
              Effect.as(Effect.logWarning("ledger judge unmetered"), NONE),
          }),
          Effect.annotateLogs({ orgId: job.orgId, root: job.root }),
          Effect.withSpan("JudgeStep.judge")
        ),
    });
});
