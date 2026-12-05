import { Option, Schema } from "effect";
import { DeliveryReason, DeliveryState } from "../../intake/delivery";
import { decodeSigningKey } from "../../intake/schemes/signing-key";
import { SourceId } from "../../schema/ids";
import { Cursor, PageLimit } from "../../schema/page";
import { Text } from "../../schema/text";
import { Mapping } from "../../sources/generic/mapping";
import { ApiKind, SourceStatus, WireKind } from "./wire-kinds";

const SecretText = Text(200).pipe(
  Schema.filter(
    (secret) =>
      Option.isSome(decodeSigningKey(secret)) ||
      "A signing secret is base64 of at least 24 bytes, optionally prefixed whsec_"
  )
);

export const SourceRef = Schema.Struct({ id: SourceId });

const CreatableKind = ApiKind.pipe(
  Schema.filter(
    (kind) => kind !== "slack" || "Connect Slack with Add source in Sources"
  )
);

export const CreateSource = Schema.Struct({
  name: Text(200),
  kind: CreatableKind,
  mapping: Schema.optional(Mapping),
  secret: Schema.optional(Schema.Redacted(SecretText)),
});

export const UpdateSource = Schema.Struct({
  id: SourceId,
  name: Schema.optional(Text(200)),
  mapping: Schema.optional(Mapping),
  enabled: Schema.optional(Schema.Boolean),
  retire: Schema.optional(Schema.Literal(true)),
});

const PersonRef = Schema.Struct({
  id: Schema.TemplateLiteral("per_", Schema.String),
  name: Schema.String,
  image: Schema.optional(Text(2048)),
});

const WebhookConfig = Schema.Struct({
  url: Schema.String,
  secretHint: Schema.String,
  fields: Schema.Array(
    Schema.Struct({ label: Schema.String, path: Schema.String })
  ),
});

export const SourceView = Schema.Struct({
  id: SourceId,
  kind: ApiKind,
  name: Text(200),
  status: SourceStatus,
  owner: PersonRef,
  visibility: Schema.Literal("workspace"),
  createdAt: Schema.DateTimeUtc,
  webhook: WebhookConfig,
  enabled: Schema.Boolean,
  retired: Schema.optional(Schema.Literal(true)),
  mapping: Schema.optional(Mapping),
  lastEvent: Schema.optional(
    Schema.Struct({ at: Schema.DateTimeUtc, title: Text(300) })
  ),
});

export const SourceList = Schema.Struct({ items: Schema.Array(SourceView) });

export const SourceWithSecret = Schema.extend(
  SourceView,
  Schema.Struct({ secret: SecretText })
);

export const SourceCatalog = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({ id: Schema.String, kind: WireKind, name: Schema.String })
  ),
});

export const DeliveriesQuery = Schema.Struct({
  sourceId: SourceId,
  cursor: Schema.optional(Cursor),
  limit: PageLimit,
});

export const DeliveryView = Schema.Struct({
  id: Schema.String,
  sourceId: SourceId,
  status: Schema.Literal("accepted", "duplicate", "rejected"),
  receivedAt: Schema.DateTimeUtc,
  eventId: Schema.optional(Schema.String),
  error: Schema.optional(Schema.String),
  state: DeliveryState,
  reason: Schema.NullOr(DeliveryReason),
  eventIds: Schema.Array(Schema.String),
});
