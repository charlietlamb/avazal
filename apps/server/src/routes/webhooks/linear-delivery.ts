import { Either, Schema } from "effect";

const MAX_SKEW_MS = 60_000;

const Envelope = Schema.parseJson(
  Schema.Struct({
    type: Schema.NonEmptyString,
    action: Schema.NonEmptyString,
    organizationId: Schema.NonEmptyString,
    webhookTimestamp: Schema.Number,
    data: Schema.optional(
      Schema.Struct({
        id: Schema.optional(Schema.String),
        issueId: Schema.optional(Schema.String),
        title: Schema.optional(Schema.String),
        state: Schema.optional(
          Schema.Struct({ type: Schema.optional(Schema.String) })
        ),
      })
    ),
    updatedFrom: Schema.optional(
      Schema.Struct({ stateId: Schema.optional(Schema.NullOr(Schema.String)) })
    ),
  })
);

const parseEnvelope = Schema.decodeUnknownEither(Envelope);
const parseDeliveryId = Schema.decodeUnknownEither(Schema.UUID);

export const isLinearRevocation = (delivery: {
  readonly type: string;
  readonly action: string;
}) => delivery.type === "OAuthApp" && delivery.action === "revoked";

export const completedIssue = (body: Uint8Array) =>
  Either.match(parseEnvelope(new TextDecoder().decode(body)), {
    onLeft: () => null,
    onRight: ({ type, action, organizationId, data, updatedFrom }) =>
      type === "Issue" &&
      action === "update" &&
      data?.id !== undefined &&
      data.state?.type === "completed" &&
      updatedFrom?.stateId !== undefined
        ? {
            linearOrganizationId: organizationId,
            issueId: data.id,
            title: data.title ?? "",
          }
        : null,
  });

export const linearDeliveryFacts = (
  headers: Readonly<Record<string, string>>,
  body: Uint8Array,
  now: number
) => {
  const id = parseDeliveryId(headers["linear-delivery"]);
  const envelope = parseEnvelope(new TextDecoder().decode(body));
  if (Either.isLeft(id) || Either.isLeft(envelope)) {
    return null;
  }
  const { type, action, organizationId, webhookTimestamp, data } =
    envelope.right;
  if (Math.abs(now - webhookTimestamp) > MAX_SKEW_MS) {
    return null;
  }
  return {
    id: id.right,
    linearOrganizationId: organizationId,
    type,
    action,
    entityId: data?.id ?? null,
    issueId: (type === "Issue" ? data?.id : data?.issueId) ?? null,
  };
};
