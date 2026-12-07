import { Clock, Config, Context, Effect, Layer } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { appendIdentities } from "../../links/store/identity-repository";
import type { StoreUnavailable } from "../../schema/errors";
import { storeCall } from "../../store/store-call";
import { audienceOf } from "../../store/visible";
import { readWatermark } from "../../store/watermark";
import { isPersonActor } from "../person-actor";
import type { ProfileContacts } from "./contacts/profile-contacts";
import { matchPlan } from "./match-plan";
import { matchProfiles } from "./match-profiles";
import type { PhotoReader } from "./photo-reader";
import { refreshProfiles, staleBefore } from "./refresh-profiles";
import {
  currentJoins,
  dueOrgs,
  readProfiles,
  saveProfiles,
} from "./store/actor-profiles";
import { readKnownActors } from "./store/roster";
import type { Sealing } from "./store/sealed-contact";

export class IdentityMatcher extends Context.Tag(
  "@avazal/ledger/IdentityMatcher"
)<
  IdentityMatcher,
  {
    readonly match: (orgId: string) => Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never>;
  }
>() {}

const matchEvery = Config.duration("LEDGER_IDENTITY_MATCH_EVERY").pipe(
  Config.withDefault("5 minutes")
);

export const IdentityMatcherLive = Layer.effect(
  IdentityMatcher,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const every = yield* matchEvery;
    const services = yield* Effect.context<
      ProfileContacts | PhotoReader | Sealing
    >();

    const match = (orgId: string) =>
      Effect.gen(function* () {
        const asOfSeq = yield* readWatermark(db, orgId);
        const seen = (yield* readKnownActors(db, {
          ...audienceOf({ orgId }),
          asOfSeq,
        })).filter(({ actor }) => isPersonActor(actor));
        const now = new Date(yield* Clock.currentTimeMillis);
        const stored = yield* readProfiles(db, orgId);
        const fresh = yield* refreshProfiles(orgId, seen, stored, now);
        yield* saveProfiles(db, orgId, fresh);
        const profiles = yield* matchProfiles(orgId, seen, [
          ...stored,
          ...fresh,
        ]);
        const plan = matchPlan(profiles, yield* currentJoins(db, orgId));
        const written =
          plan.length === 0
            ? []
            : yield* storeCall(() => appendIdentities(db, orgId, plan));
        return written.filter((row) => row._tag === "logged").length;
      }).pipe(
        Effect.provide(services),
        Effect.annotateLogs({ orgId }),
        Effect.withSpan("IdentityMatcher.match", { attributes: { orgId } })
      );

    const due = Effect.flatMap(Clock.currentTimeMillis, (now) =>
      dueOrgs(db, staleBefore(new Date(now)))
    );

    const pass = Effect.flatMap(due, (orgs) =>
      Effect.forEach(orgs, ({ orgId }) =>
        match(orgId).pipe(
          Effect.catchAll((error) =>
            Effect.logWarning("identity match failed", error)
          )
        )
      )
    );

    const run = Effect.forever(
      pass.pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("identity match pass failed", error)
        ),
        Effect.zipRight(Effect.sleep(every))
      )
    ).pipe(Effect.withSpan("IdentityMatcher.run"));

    return IdentityMatcher.of({ match, run });
  })
);

export const IdentityMatcherWorkersLive = Layer.scopedDiscard(
  Effect.flatMap(IdentityMatcher, (matcher) => Effect.forkScoped(matcher.run))
);
