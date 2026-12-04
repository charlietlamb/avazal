import { Schema } from "effect";
import { Mapping } from "../../sources/generic/mapping";
import { SigningSecret } from "../schemes/signing-secrets";

export const SourceRow = Schema.Struct({
  id: Schema.String,
  kind: Schema.String,
  name: Schema.String,
  enabled: Schema.Boolean,
  generation: Schema.Number,
  secrets: Schema.NullOr(Schema.Uint8ArrayFromSelf),
  mapping: Schema.NullOr(Mapping),
});

export const SecretsJson = Schema.parseJson(Schema.Array(SigningSecret));

export interface SourceRecord {
  readonly enabled: boolean;
  readonly generation: number;
  readonly id: string;
  readonly kind: string;
  readonly mapping: Mapping | undefined;
  readonly name: string;
  readonly secrets: readonly SigningSecret[];
}

export interface NewSource {
  readonly createdBy: string;
  readonly kind: string;
  readonly mapping?: Mapping;
  readonly name: string;
  readonly secrets: readonly SigningSecret[];
}
