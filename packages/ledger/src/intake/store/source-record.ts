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

export const SourceSummaryRow = SourceRow.omit("secrets", "generation");

export interface SourceSummary {
  readonly enabled: boolean;
  readonly id: string;
  readonly kind: string;
  readonly mapping: Mapping | undefined;
  readonly name: string;
}

export interface SourceRecord extends SourceSummary {
  readonly generation: number;
  readonly secrets: readonly SigningSecret[];
}

export interface SourcePatch {
  readonly enabled?: boolean;
  readonly mapping?: Mapping;
  readonly name?: string;
}

export interface NewSource {
  readonly createdBy: string;
  readonly kind: string;
  readonly mapping?: Mapping;
  readonly name: string;
  readonly secrets: readonly SigningSecret[];
}
