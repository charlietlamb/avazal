import { Array as Arr, Schema } from "effect";
import { SourceKind } from "../../sources/source-kind";

type WireOf<Kind extends string> = Kind extends "generic" ? "webhook" : Kind;
type KindOf<Wire extends string> = Wire extends "webhook" ? "generic" : Wire;

export const SourceStatus = Schema.Literal("live", "disconnected", "waiting");

export const sourceStatus = ({
  enabled,
  received,
}: {
  readonly enabled: boolean;
  readonly received: boolean;
}): typeof SourceStatus.Type => {
  if (!enabled) {
    return "disconnected";
  }
  return received ? "live" : "waiting";
};

const KIND_NAMES: Readonly<Record<string, string>> = {
  webhook: "Webhook",
  github: "GitHub",
  slack: "Slack",
};

export const toWire = <Kind extends string>(kind: Kind) =>
  (kind === "generic" ? "webhook" : kind) as WireOf<Kind>;

export const fromWire = <Wire extends string>(wire: Wire) =>
  (wire === "webhook" ? "generic" : wire) as KindOf<Wire>;

export const WireKind = Schema.Literal(
  ...Arr.map(SourceKind.literals, (kind) => toWire(kind))
);

export const ApiKind = Schema.transform(WireKind, SourceKind, {
  strict: true,
  decode: (wire) => fromWire(wire),
  encode: (kind) => toWire(kind),
});

export const catalogOf = <Kind extends string>(
  registry: Readonly<Record<Kind, unknown>>
) =>
  (Object.keys(registry) as Kind[]).map((kind) => {
    const wire = toWire(kind);
    return { id: `cat_${wire}`, kind: wire, name: KIND_NAMES[wire] ?? wire };
  });
