import { Schema } from "effect";
import { Mapping } from "../../sources/generic/mapping";
import { SigningSecret } from "../schemes/signing-secrets";

export const SourceRow = Schema.Struct({
  id: Schema.String,
  kind: Schema.String,
  name: Schema.String,
  enabled: Schema.Boolean,
  retired: Schema.Boolean,
  generation: Schema.Number,
  secrets: Schema.NullOr(Schema.Uint8ArrayFromSelf),
  mapping: Schema.NullOr(Mapping),
  created_by: Schema.String,
  created_micros: Schema.NumberFromString,
  received: Schema.Boolean,
});

export const SecretsJson = Schema.parseJson(Schema.Array(SigningSecret));

export interface SourceSummary {
  readonly createdBy: string;
  readonly createdMicros: number;
  readonly enabled: boolean;
  readonly id: string;
  readonly kind: string;
  readonly mapping: Mapping | undefined;
  readonly name: string;
  readonly received: boolean;
  readonly retired: boolean;
}

export interface SourceRecord extends SourceSummary {
  readonly generation: number;
  readonly secrets: readonly SigningSecret[];
}

export interface SourcePatch {
  readonly enabled?: boolean;
  readonly mapping?: Mapping;
  readonly name?: string;
  readonly retire?: true;
}

export const summaryOf = (row: typeof SourceRow.Type): SourceSummary => ({
  id: row.id,
  kind: row.kind,
  name: row.name,
  enabled: row.enabled,
  retired: row.retired,
  mapping: row.mapping ?? undefined,
  createdBy: row.created_by,
  createdMicros: row.created_micros,
  received: row.received,
});

export interface NewSource {
  readonly createdBy: string;
  readonly kind: string;
  readonly mapping?: Mapping;
  readonly name: string;
  readonly secrets: readonly SigningSecret[];
}
