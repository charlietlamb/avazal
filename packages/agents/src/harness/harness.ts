import type { RunEvent } from "@avazal/schema/agents/runs/events";
import type {
  Captain,
  HarnessId,
  Target,
} from "@avazal/schema/agents/runs/harness";
import type { RunImage } from "@avazal/schema/agents/runs/image";
import type { FollowUp } from "@avazal/schema/agents/runs/run";
import type { HttpClient } from "@effect/platform";
import type { Effect, Option, Redacted, Stream } from "effect";
import type { HarnessError } from "./harness-error";

export interface Probe {
  readonly principal: string;
  readonly targets: readonly Target[];
}

export interface Requester {
  readonly email: string;
  readonly name: string;
}

export interface StartInput {
  readonly captainId: string | null;
  readonly images: readonly RunImage[];
  readonly prompt: string;
  readonly requester: Requester;
  readonly requestId: string;
  readonly secrets: Readonly<Record<string, string>>;
  readonly targetId: string | null;
  readonly title: string;
}

export interface ExternalRun {
  readonly id: string;
  readonly url: string | null;
}

export interface ExternalSession extends ExternalRun {
  readonly activeAt: Date;
  readonly archived: boolean;
  readonly title: string;
}

export interface Framed {
  readonly cursor: Option.Option<string>;
  readonly end?: true;
  readonly event: RunEvent | null;
  readonly key: string | null;
}

export type TokenSource = Effect.Effect<
  Redacted.Redacted<string>,
  HarnessError
>;

export interface SessionClient {
  readonly cancel?: (externalId: string) => Effect.Effect<void, HarnessError>;
  readonly events?: (
    externalId: string,
    cursor: Option.Option<string>
  ) => Stream.Stream<Framed, HarnessError>;
  readonly send?: (
    externalId: string,
    message: FollowUp
  ) => Effect.Effect<void, HarnessError>;
}

export interface HarnessClient extends SessionClient {
  readonly cancel: (externalId: string) => Effect.Effect<void, HarnessError>;
  readonly captains?: (
    targetId: string
  ) => Effect.Effect<readonly Captain[], HarnessError>;
  readonly events: (
    externalId: string,
    cursor: Option.Option<string>
  ) => Stream.Stream<Framed, HarnessError>;
  readonly find: (
    sessionId: string
  ) => Effect.Effect<Option.Option<ExternalRun>, HarnessError>;
  readonly probe: Effect.Effect<Probe, HarnessError>;
  readonly recent?: (
    requester: Requester
  ) => Effect.Effect<readonly ExternalSession[], HarnessError>;
  readonly send: (
    externalId: string,
    message: FollowUp
  ) => Effect.Effect<void, HarnessError>;
  readonly start: (
    input: StartInput
  ) => Effect.Effect<ExternalRun, HarnessError>;
}

export interface Harness {
  readonly http: (
    token: TokenSource
  ) => Effect.Effect<HarnessClient, never, HttpClient.HttpClient>;
  readonly id: HarnessId;
  readonly repositories?: "github";
}
