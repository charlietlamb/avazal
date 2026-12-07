import { Headers } from "@effect/platform";
import { DateTime, Effect, Layer, Redacted } from "effect";
import { DoorLive } from "../../src/intake/door";
import { EventsWriteLive } from "../../src/intake/events-write";
import { IntakeLimitsLive } from "../../src/intake/intake-limits";
import { IntakeRateLive } from "../../src/intake/intake-rate";
import { MapJobLive } from "../../src/intake/map-job";
import { signStandardWebhook } from "../../src/intake/schemes/standard-webhooks";
import { IntakeStore } from "../../src/intake/store/intake-store";
import { IntakeStoreLive } from "../../src/intake/store/intake-store-live";
import type { NewSource } from "../../src/intake/store/source-record";
import type { Mapping } from "../../src/sources/generic/mapping";
import { SourceAdaptersLive } from "../../src/sources/source-adapters";
import { EventStoreLive } from "../../src/store/event-store-live";
import { DeadLettersLive } from "../../src/sweeper/dead-letters";
import { SweeperLive } from "../../src/sweeper/sweeper";
import { SenderNamesTest } from "./test-senders";
import { withStore } from "./test-store";

const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";

const IntakeStoreAndLimits = IntakeStoreLive.pipe(
  Layer.provideMerge(IntakeLimitsLive)
);

export const intakeLayer = withStore(
  Layer.mergeAll(
    DoorLive,
    MapJobLive,
    EventsWriteLive,
    SweeperLive,
    DeadLettersLive
  ).pipe(
    Layer.provide(SenderNamesTest),
    Layer.provideMerge(IntakeRateLive),
    Layer.provideMerge(IntakeStoreAndLimits),
    Layer.provideMerge(SourceAdaptersLive),
    Layer.provideMerge(EventStoreLive)
  )
);

export const genericSource = (
  orgId: string,
  options: Partial<NewSource> & { readonly mapping?: Mapping } = {}
) =>
  Effect.flatMap(IntakeStore, (store) =>
    store.createSource(orgId, {
      kind: "generic",
      name: "Deploys",
      createdBy: "key_test",
      secrets: [{ value: Redacted.make(SECRET) }],
      ...options,
    })
  );

const encoder = new TextEncoder();

export const signed = (
  body: unknown,
  id: string,
  nowMillis: number,
  secret = SECRET
) => {
  const bytes = encoder.encode(JSON.stringify(body));
  const timestamp = String(Math.floor(nowMillis / 1000));
  return {
    body: bytes,
    headers: Headers.fromInput({
      "webhook-id": id,
      "webhook-timestamp": timestamp,
      "webhook-signature": signStandardWebhook(secret, id, timestamp, bytes),
    }),
  };
};

export const nowMillis = Effect.map(DateTime.now, DateTime.toEpochMillis);
