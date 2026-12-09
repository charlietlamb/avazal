import { Option, Schema } from "effect";
import { DeliveryReason, DeliveryState } from "../../intake/delivery";
import { decodeSigningKey } from "../../intake/schemes/signing-key";
import { GithubScope } from "../../schema/github-scope";
import { SourceId } from "../../schema/ids";
import { Cursor, PageLimit } from "../../schema/page";
import { Text } from "../../schema/text";
import { Mapping } from "../../sources/generic/mapping";
import { WebhookSender } from "../../sources/generic/sender/webhook-sender";
import { CreatableKind, PublicKind, SourceStatus } from "./wire-kinds";

const SecretText = Text(200).pipe(
  Schema.filter(
    (secret) =>
      Option.isSome(decodeSigningKey(secret)) ||
      "A signing secret is base64 of at least 24 bytes, optionally prefixed whsec_"
  )
);

export const SourceRef = Schema.Struct({ id: SourceId });

export const SourcesQuery = Schema.Struct({
  kind: Schema.optional(PublicKind),
  status: Schema.optional(SourceStatus),
});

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
  scope: Schema.optional(GithubScope),
});

export const ConnectableKind = Schema.Literal(
  "slack",
  "github",
  "linear",
  "gmail"
);
export type ConnectableKind = typeof ConnectableKind.Type;

const Organization = { organization: Schema.optional(Schema.Boolean) };

export const ConnectSource = Schema.Struct({
  kind: ConnectableKind,
  id: Schema.optional(SourceId),
  ...Organization,
});

export const DisconnectSource = Schema.Struct({
  id: SourceId,
  ...Organization,
});

export const Connecting = Schema.Struct({ url: Text(2048) });

const PersonRef = Schema.Struct({
  id: Schema.TemplateLiteral("per_", Schema.String),
  name: Schema.String,
  image: Schema.optional(Text(2048)),
});

const Endpoint = {
  url: Schema.String,
  secretHint: Schema.String,
};

const WebhookConfig = Schema.Struct({
  ...Endpoint,
  fields: Schema.Array(
    Schema.Struct({ label: Schema.String, path: Schema.String })
  ),
  sender: Schema.optional(WebhookSender),
});

const GithubApp = Schema.Struct({
  via: Schema.Literal("app"),
  installationId: Schema.String,
  account: Schema.String,
  manageUrl: Schema.String,
  repositories: Schema.NonNegativeInt,
  scope: GithubScope,
});

const GithubWebhook = Schema.Struct({
  via: Schema.Literal("webhook"),
  ...Endpoint,
});

export const GithubDetail = Schema.Union(GithubApp, GithubWebhook);
export const SlackDetail = Schema.Struct({
  teamId: Schema.optional(Schema.String),
  connected: Schema.Boolean,
  people: Schema.Number,
  organization: Schema.Boolean,
});
export const LinearDetail = Schema.Struct({
  organizationId: Schema.String,
  urlKey: Schema.String,
});
export const GmailDetail = Schema.Struct({
  email: Schema.String,
  labels: Schema.Array(Schema.String),
});

const Common = {
  id: SourceId,
  name: Text(200),
  status: SourceStatus,
  owner: PersonRef,
  visibility: Schema.Literal("workspace", "private"),
  createdAt: Schema.DateTimeUtc,
  enabled: Schema.Boolean,
  mapping: Schema.optional(Mapping),
  lastEvent: Schema.optional(
    Schema.Struct({ at: Schema.DateTimeUtc, title: Text(300) })
  ),
};

export const SourceView = Schema.Union(
  Schema.Struct({
    ...Common,
    kind: Schema.Literal("webhook"),
    webhook: WebhookConfig,
  }),
  Schema.Struct({
    ...Common,
    kind: Schema.Literal("github"),
    github: GithubDetail,
  }),
  Schema.Struct({
    ...Common,
    kind: Schema.Literal("slack"),
    slack: SlackDetail,
  }),
  Schema.Struct({
    ...Common,
    kind: Schema.Literal("linear"),
    linear: LinearDetail,
  }),
  Schema.Struct({
    ...Common,
    kind: Schema.Literal("gmail"),
    gmail: GmailDetail,
  })
);
export type SourceView = typeof SourceView.Type;

export const SourceList = Schema.Struct({ items: Schema.Array(SourceView) });

const withSecret = () =>
  Schema.extend(SourceView, Schema.Struct({ secret: SecretText }));

export const SourceWithSecret = withSecret();
export const CreatedSource = withSecret();

export const SourceCatalog = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      kind: PublicKind,
      name: Schema.String,
      connects: Schema.Array(Schema.Literal("oauth", "webhook")),
      target: Schema.optional(
        Schema.Literal("channel", "repo", "team", "label")
      ),
    })
  ),
});

export const TargetsQuery = Schema.Struct({
  sourceId: SourceId,
  cursor: Schema.optional(Cursor),
  ...Organization,
});

export const TargetView = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  recorded: Schema.Boolean,
  paused: Schema.optional(Schema.Boolean),
  restricted: Schema.optional(Schema.Boolean),
  shared: Schema.optional(Schema.Boolean),
  joined: Schema.optional(Schema.Boolean),
  key: Schema.optional(Schema.String),
  members: Schema.optional(Schema.NonNegativeInt),
  issues: Schema.optional(Schema.NonNegativeInt),
  pushedAt: Schema.optional(Schema.String),
});
export type TargetView = typeof TargetView.Type;

export const TargetPage = Schema.Struct({
  items: Schema.Array(TargetView),
  nextCursor: Schema.NullOr(Cursor),
});
export type TargetPage = typeof TargetPage.Type;

export const SetTargets = Schema.Struct({
  sourceId: SourceId,
  ids: Schema.Array(Text(100)).pipe(Schema.maxItems(1000)),
  ...Organization,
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
