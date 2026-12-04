import { Schema } from "effect";
import { DeliveryReason, DeliveryState } from "../../intake/delivery";
import { SourceId } from "../../schema/ids";
import { Cursor, PageLimit } from "../../schema/page";
import { Text } from "../../schema/text";
import { Mapping } from "../../sources/generic/mapping";
import { SourceKind } from "../../sources/source-adapters";

const SecretText = Text(200).pipe(Schema.minLength(24));

export const SourceRef = Schema.Struct({ id: SourceId });

export const CreateSource = Schema.Struct({
  name: Text(200),
  kind: SourceKind,
  mapping: Schema.optional(Mapping),
  secret: Schema.optional(Schema.Redacted(SecretText)),
});

export const UpdateSource = Schema.Struct({
  id: SourceId,
  name: Schema.optional(Text(200)),
  mapping: Schema.optional(Mapping),
  enabled: Schema.optional(Schema.Boolean),
});

export const SourceView = Schema.Struct({
  id: SourceId,
  kind: SourceKind,
  name: Text(200),
  enabled: Schema.Boolean,
  mapping: Schema.optional(Mapping),
});

export const SourceList = Schema.Struct({ items: Schema.Array(SourceView) });

export const SourceWithSecret = Schema.extend(
  SourceView,
  Schema.Struct({ secret: SecretText })
);

export const DeliveriesQuery = Schema.Struct({
  sourceId: SourceId,
  cursor: Schema.optional(Cursor),
  limit: PageLimit,
});

export const DeliveryView = Schema.Struct({
  id: Schema.String,
  state: DeliveryState,
  reason: Schema.NullOr(DeliveryReason),
  eventIds: Schema.Array(Schema.String),
  receivedAt: Schema.DateTimeUtc,
});
