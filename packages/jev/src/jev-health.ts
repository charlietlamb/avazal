import { Context, Effect, Layer, Option, Ref } from "effect";

export interface JevCallRecord {
  readonly at: string;
  readonly meter: string;
  readonly outcome: string;
}

export interface JevStatus {
  readonly configured: boolean;
  readonly keyPrefix: string | null;
  readonly lastError: JevCallRecord | null;
  readonly lastOk: JevCallRecord | null;
  readonly model: string | null;
}

const UNCONFIGURED: JevStatus = {
  configured: false,
  keyPrefix: null,
  model: null,
  lastOk: null,
  lastError: null,
};

export class JevHealth extends Context.Tag("@avazal/jev/JevHealth")<
  JevHealth,
  Ref.Ref<JevStatus>
>() {}

export const JevHealthLive = Layer.effect(JevHealth, Ref.make(UNCONFIGURED));

export const updateJevHealth = (update: (status: JevStatus) => JevStatus) =>
  Effect.flatMap(Effect.serviceOption(JevHealth), (health) =>
    Option.match(health, {
      onNone: () => Effect.void,
      onSome: (ref) => Ref.update(ref, update),
    })
  );
