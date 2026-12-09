import { Schema } from "effect";
import { Mapping } from "../../sources/generic/mapping";
import type { WebhookSender } from "../../sources/generic/sender/webhook-sender";
import { SigningSecret } from "../schemes/signing-secrets";

export const SourceRow = Schema.Struct({
  id: Schema.String,
  kind: Schema.String,
  name: Schema.String,
  enabled: Schema.Boolean,
  generation: Schema.Number,
  secrets: Schema.NullOr(Schema.Uint8ArrayFromSelf),
  mapping: Schema.NullOr(Mapping),
  created_by: Schema.String,
  created_micros: Schema.NumberFromString,
  received: Schema.Boolean,
  private_to: Schema.NullOr(Schema.String),
  sender_domain: Schema.NullOr(Schema.String),
  sender_name: Schema.NullOr(Schema.String),
  sender_logo: Schema.NullOr(Schema.String),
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
  readonly privateTo: string | undefined;
  readonly received: boolean;
  readonly sender: WebhookSender | undefined;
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

const senderOf = (row: typeof SourceRow.Type): WebhookSender | undefined =>
  row.sender_domain === null
    ? undefined
    : {
        domain: row.sender_domain,
        ...(row.sender_name === null ? {} : { name: row.sender_name }),
        ...(row.sender_logo === null ? {} : { logo: row.sender_logo }),
      };

export const summaryOf = (row: typeof SourceRow.Type): SourceSummary => ({
  id: row.id,
  kind: row.kind,
  name: row.name,
  enabled: row.enabled,
  mapping: row.mapping ?? undefined,
  createdBy: row.created_by,
  createdMicros: row.created_micros,
  received: row.received,
  privateTo: row.private_to ?? undefined,
  sender: senderOf(row),
});

export interface NewSource {
  readonly createdBy: string;
  readonly kind: string;
  readonly mapping?: Mapping;
  readonly name: string;
  readonly secrets: readonly SigningSecret[];
}
