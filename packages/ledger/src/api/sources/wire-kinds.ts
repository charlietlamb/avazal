import { Schema } from "effect";
import { SourceKind } from "../../sources/source-kind";

export const PublicKind = Schema.Literal(
  "webhook",
  "github",
  "slack",
  "linear",
  "gmail"
);
export type PublicKind = typeof PublicKind.Type;

export const SourceStatus = Schema.Literal(
  "live",
  "waiting",
  "paused",
  "error",
  "disconnected",
  "revoked"
);
export type SourceStatus = typeof SourceStatus.Type;

export const sourceStatus = ({
  enabled,
  received,
}: {
  readonly enabled: boolean;
  readonly received: boolean;
}): SourceStatus => {
  if (!enabled) {
    return "disconnected";
  }
  return received ? "live" : "waiting";
};

const PUBLIC_KINDS: Readonly<Record<string, PublicKind>> = {
  generic: "webhook",
  github: "github",
  github_app: "github",
  slack: "slack",
  linear_app: "linear",
  gmail: "gmail",
};

export const isPublicStored = (stored: string) => stored in PUBLIC_KINDS;

export const publicKind = (stored: string): PublicKind =>
  PUBLIC_KINDS[stored] ?? "webhook";

export const storedKinds = (kinds: readonly PublicKind[]) =>
  Object.keys(PUBLIC_KINDS).filter((stored) =>
    kinds.includes(publicKind(stored))
  );

export const CreatableKind = Schema.transform(
  Schema.Literal("webhook", "github"),
  SourceKind,
  {
    strict: false,
    decode: (wire) => (wire === "webhook" ? "generic" : wire),
    encode: (kind) => publicKind(kind),
  }
);
