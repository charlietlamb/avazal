import { Option, Schema } from "effect";
import {
  PROVIDERS,
  type Provider,
} from "@/ledger/features/onboarding/providers";

const Outcome = Schema.Literal(
  "connected",
  "updated",
  "approval",
  "cancelled",
  "failed",
  "conflict",
  "owner",
  "skipped"
);

export type Outcome = typeof Outcome.Type;

const Step = Schema.Struct({
  kind: Schema.Literal(...PROVIDERS),
  outcome: Schema.optional(Outcome),
  error: Schema.optional(Outcome),
  id: Schema.optional(Schema.String),
  opened: Schema.optional(Schema.Boolean),
});

export type RelayStep = typeof Step.Type;

const Relay = Schema.Struct({
  steps: Schema.Array(Step),
  stage: Schema.Literal("relay", "scope", "live"),
  startedAt: Schema.Number,
  finishedAt: Schema.optional(Schema.Number),
});

export type Relay = typeof Relay.Type;

const RELAY_KEY = "avazal.onboarding.relay";
const DISMISSED_KEY = "avazal.onboarding.dismissed";

const listeners = new Set<() => void>();
let cached: { readonly raw: string | null; readonly relay?: Relay } = {
  raw: null,
};

const decode = Schema.decodeUnknownOption(Schema.parseJson(Relay));

export const readRelay = () => {
  const raw = sessionStorage.getItem(RELAY_KEY);
  if (raw !== cached.raw) {
    cached = {
      raw,
      relay: raw === null ? undefined : Option.getOrUndefined(decode(raw)),
    };
  }
  return cached.relay;
};

const notify = () => {
  for (const listener of listeners) {
    listener();
  }
};

const writeRelay = (relay: Relay | undefined) => {
  if (relay === undefined) {
    sessionStorage.removeItem(RELAY_KEY);
  } else {
    sessionStorage.setItem(RELAY_KEY, JSON.stringify(relay));
  }
  notify();
};

export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const isConnected = (outcome?: Outcome) =>
  outcome === "connected" || outcome === "updated";

export const currentStep = (relay: Relay) =>
  relay.steps.find((step) => step.outcome === undefined);

const nextStage = (steps: readonly RelayStep[]) => {
  if (steps.some((step) => step.outcome === undefined)) {
    return "relay";
  }
  return steps.some((step) => isConnected(step.outcome)) ? "scope" : "live";
};

const update = (patch: (relay: Relay) => Relay) => {
  const relay = readRelay();
  if (relay !== undefined) {
    writeRelay(patch(relay));
  }
};

export const startRelay = (kinds: readonly Provider[]) =>
  writeRelay({
    steps: kinds.map((kind) => ({ kind })),
    stage: "relay",
    startedAt: Date.now(),
  });

const landed = (step: RelayStep) =>
  isConnected(step.outcome) || step.outcome === "approval";

const advances = (outcome: Outcome) =>
  isConnected(outcome) || outcome === "approval" || outcome === "skipped";

const settle = (step: RelayStep, outcome: Outcome, id?: string): RelayStep =>
  advances(outcome)
    ? {
        kind: step.kind,
        outcome,
        ...(id === undefined ? {} : { id }),
      }
    : { kind: step.kind, error: outcome };

export const resolveStep = (kind: Provider, outcome: Outcome, id?: string) => {
  const relay = readRelay();
  if (relay === undefined) {
    return;
  }
  const steps = relay.steps.map((step) =>
    step.kind === kind && step.outcome === undefined
      ? settle(step, outcome, id)
      : step
  );
  const stage = nextStage(steps);
  writeRelay(
    stage === "live" && !steps.some(landed)
      ? undefined
      : {
          ...relay,
          steps,
          stage,
          ...(stage === "live" ? { finishedAt: Date.now() } : {}),
        }
  );
};

export const markOpened = (kind: Provider) =>
  update((relay) => ({
    ...relay,
    steps: relay.steps.map((step) =>
      step.kind === kind ? { kind, opened: true } : step
    ),
  }));

export const finishRelay = () =>
  update((relay) => ({ ...relay, stage: "live", finishedAt: Date.now() }));

export const clearRelay = () => writeRelay(undefined);

export const isDismissed = () => localStorage.getItem(DISMISSED_KEY) !== null;

export const dismissFirstRun = () => {
  localStorage.setItem(DISMISSED_KEY, "1");
  notify();
};

export const restoreFirstRun = () => {
  localStorage.removeItem(DISMISSED_KEY);
  notify();
};
