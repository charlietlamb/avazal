import { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";

const text = Schema.optional(Schema.NullOr(Schema.String));
const seconds = Schema.optional(Schema.NullOr(Schema.Number));

export const WireTeam = Schema.Struct({
  id: ExternalId,
  name: Schema.optionalWith(Schema.String, { default: () => "" }),
  domain: text,
});
export type WireTeam = typeof WireTeam.Type;

export const WireUser = Schema.Struct({
  id: ExternalId,
  name: text,
  real_name: text,
  profile: Schema.optional(
    Schema.Struct({
      real_name: text,
      display_name: text,
      email: text,
      image_48: text,
    })
  ),
});
export type WireUser = typeof WireUser.Type;

const WireChannel = Schema.Struct({ id: ExternalId, name: text });

const WirePayload = Schema.Struct({
  channel: Schema.optional(WireChannel),
  message: text,
  is_external_limited: Schema.optional(Schema.Boolean),
  introducing_user: Schema.optional(WireUser),
});

export const WireAcceptance = Schema.Struct({
  approval_status: Schema.String,
  date_accepted: seconds,
  date_invalid: seconds,
  accepting_team: WireTeam,
  accepting_user: Schema.optional(WireUser),
  reviews: Schema.optionalWith(
    Schema.Array(
      Schema.Struct({ type: Schema.String, reviewing_team: WireTeam })
    ),
    { default: () => [] }
  ),
});
export type WireAcceptance = typeof WireAcceptance.Type;

const WireInviteFields = {
  id: Schema.optional(ExternalId),
  date_created: seconds,
  date_invalid: seconds,
  inviting_team: Schema.optional(WireTeam),
  inviting_user: Schema.optional(WireUser),
  recipient_email: text,
  message: text,
  link: text,
};

export const WireInvite = Schema.Struct({
  ...WireInviteFields,
  direction: Schema.Literal("incoming", "outgoing"),
  status: Schema.String,
  invite_type: Schema.optional(Schema.String),
  channel: Schema.optional(WireChannel),
  invite: Schema.optional(Schema.Struct(WireInviteFields)),
  invite_payload: Schema.optional(WirePayload),
  invite_request: Schema.optional(Schema.Struct({ date_denied: seconds })),
  acceptances: Schema.optionalWith(Schema.Array(WireAcceptance), {
    default: () => [],
  }),
});
export type WireInvite = typeof WireInvite.Type;

export const InvitesListed = Schema.Struct({
  connect_invites: Schema.optionalWith(Schema.Array(Schema.Unknown), {
    default: () => [],
  }),
});
