import { Listener } from "@avazal/db-client/listener";
import { Duration, Effect, Layer, Option } from "effect";
import { holdLease, now } from "../../db/lease-clock";
import { LedgerDatabase } from "../../db/ledger-database";
import { IntakeLimits } from "../../intake/intake-limits";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { followChannel } from "../../store/tail-follower";
import { audienceOf } from "../../store/visible";
import { readWatermark } from "../../store/watermark";
import { unsupported } from "../catalogue";
import { decide } from "../decide";
import { deliver, notSent } from "../delivery";
import { destinationsOf, ME } from "../destinations";
import { FireDispatch } from "../fire-dispatch";
import { fireText } from "../fire-text";
import { SlackSender } from "../slack-sender";
import { TriggerConfig } from "../trigger-config";
import { candidates } from "./candidates";
import {
  type ClaimedFire,
  claimFires,
  FIRES_CHANNEL,
  markSending,
  settleFire,
} from "./fires-repository";
import { armedOf, type StoredTrigger, triggerById } from "./trigger-repository";

const CLAIM_BATCH = 25;
const SEND_CONCURRENCY = 4;
const FIRE_LEASE = Duration.minutes(5);
const EPOCH = new Date(0);
const DESTINATION_REMOVED = "destination_removed";

const isLegacyRule = ({ draft: { condition, when } }: StoredTrigger) =>
  condition === undefined &&
  when.sources.every((source) => unsupported(source).length === 0);

export const FireDispatchLive = Layer.effect(
  FireDispatch,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const sender = yield* SlackSender;
    const { services } = yield* makeStoreMethods("FireDispatch");
    const { maxAttempts } = yield* IntakeLimits;
    const { retries, backoff, site } = yield* TriggerConfig;

    const textFor = (
      fire: ClaimedFire & { readonly seq: number; readonly type: string },
      trigger: StoredTrigger
    ) =>
      Effect.gen(function* () {
        const { orgId } = fire;
        const found = yield* candidates(
          db,
          audienceOf({ orgId, person: trigger.ownerId }),
          {
            after: fire.seq - 1,
            upTo: yield* readWatermark(db, orgId),
            since: EPOCH,
            types: [fire.type],
            eventId: fire.eventId,
          }
        );
        const armed = armedOf(trigger);
        const decision = found
          .filter(({ workId }) => workId === fire.workId)
          .flatMap(({ facts }) =>
            armed.sources.flatMap((source) =>
              Option.toArray(
                decide({ enabledAt: armed.enabledAt, source }, facts)
              ).map((decided) => ({ ...decided, repo: facts.repo }))
            )
          )
          .find(({ cause }) => cause === fire.cause);
        return Option.map(Option.fromNullable(decision), ({ tickets, repo }) =>
          fireText({
            cause: fire.cause,
            chainUrl: new URL(`/chains/${fire.workId}`, site).href,
            note: trigger.draft.prompt,
            tickets,
            refs: trigger.draft.refs,
            toOwner: fire.destination === ME,
            ...(repo === undefined ? {} : { repo }),
          })
        );
      });

    const settlementFor = (fire: ClaimedFire, token: string) =>
      Effect.gen(function* () {
        const trigger = yield* triggerById(db, fire.orgId, fire.triggerId);
        if (Option.isNone(trigger) || !trigger.value.enabled) {
          return Option.some(notSent("trigger_off"));
        }
        if (!isLegacyRule(trigger.value)) {
          return Option.some(notSent("rule_changed"));
        }
        if (!destinationsOf(trigger.value.draft).includes(fire.destination)) {
          return Option.some(notSent(DESTINATION_REMOVED));
        }
        const { seq, type } = fire;
        if (seq === undefined || type === undefined) {
          return Option.some(notSent("event_gone"));
        }
        const text = yield* textFor({ ...fire, seq, type }, trigger.value);
        if (Option.isNone(text)) {
          return Option.some(notSent("no_longer_matches"));
        }
        const held = yield* storeCall(() =>
          markSending(db, fire, token, trigger.value)
        );
        if (!held) {
          return Option.none();
        }
        return Option.some(
          yield* deliver(
            sender.send({
              orgId: fire.orgId,
              ownerId: trigger.value.ownerId,
              destination: fire.destination,
              text: text.value,
            }),
            retries,
            backoff
          )
        );
      });

    const handle = (fire: ClaimedFire, token: string) =>
      Effect.gen(function* () {
        const settlement = yield* settlementFor(fire, token);
        if (Option.isNone(settlement)) {
          return yield* Effect.logWarning("fire lease lost before send");
        }
        const at = yield* now;
        yield* storeCall(() =>
          settleFire(db, fire, token, settlement.value, at)
        );
      }).pipe(
        Effect.provide(services),
        Effect.catchAll((error) => Effect.logWarning("fire failed", error)),
        Effect.catchAllDefect((defect) =>
          Effect.logWarning("fire failed", defect)
        ),
        Effect.annotateLogs({ orgId: fire.orgId, fireId: fire.id }),
        Effect.withSpan("FireDispatch.deliver")
      );

    const runOnce = Effect.gen(function* () {
      const held = yield* holdLease(FIRE_LEASE, maxAttempts);
      const fires = yield* storeCall(() => claimFires(db, CLAIM_BATCH, held));
      yield* Effect.forEach(fires, (fire) => handle(fire, held.token), {
        concurrency: SEND_CONCURRENCY,
        discard: true,
      });
      return fires.length;
    }).pipe(Effect.withSpan("FireDispatch.claim"));

    const run = followChannel(
      listener,
      FIRES_CHANNEL,
      runOnce.pipe(
        Effect.repeat({ while: (claimed) => claimed === CLAIM_BATCH })
      ),
      "fire dispatch pass failed"
    ).pipe(Effect.withSpan("FireDispatch.run"));

    return FireDispatch.of({ runOnce, run });
  })
);
