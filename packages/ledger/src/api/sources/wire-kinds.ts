import { Schema } from "effect";
import { SourceKind } from "../../sources/source-adapters";

const WIRE_KINDS = {
  generic: { kind: "webhook", name: "Webhook" },
} as const satisfies Record<
  SourceKind,
  { readonly kind: string; readonly name: string }
>;

export const WireKind = Schema.Literal("webhook");

export const ApiKind = Schema.transform(WireKind, SourceKind, {
  strict: true,
  decode: () => "generic" as const,
  encode: (kind) => WIRE_KINDS[kind].kind,
});

export const catalog = SourceKind.literals.map((kind) => ({
  id: `cat_${WIRE_KINDS[kind].kind}`,
  kind: WIRE_KINDS[kind].kind,
  name: WIRE_KINDS[kind].name,
}));
