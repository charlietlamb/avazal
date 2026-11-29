import { Option, Schema } from "effect";

export const SLACK_OPENID_DISCOVERY_URL =
  "https://slack.com/.well-known/openid-configuration";

const SlackSigninClaims = Schema.Struct({
  email: Schema.NonEmptyTrimmedString,
  email_verified: Schema.optionalWith(Schema.Boolean, {
    default: () => false,
  }),
  name: Schema.optional(Schema.String),
  picture: Schema.optional(Schema.String),
  "https://slack.com/user_id": Schema.NonEmptyTrimmedString,
  "https://slack.com/team_id": Schema.NonEmptyTrimmedString,
});

const IdTokenPayload = Schema.compose(
  Schema.StringFromBase64Url,
  Schema.parseJson(SlackSigninClaims)
);
const decodePayload = Schema.decodeUnknownOption(IdTokenPayload);

export interface SlackSignin {
  readonly email: string;
  readonly emailVerified: boolean;
  readonly image: string | undefined;
  readonly name: string;
  readonly teamId: string;
  readonly userId: string;
}

export const slackSigninOf = (
  idToken: string | null | undefined
): Option.Option<SlackSignin> =>
  Option.map(decodePayload(idToken?.split(".")[1]), (claims) => ({
    email: claims.email,
    emailVerified: claims.email_verified,
    image: claims.picture,
    name: claims.name ?? claims.email,
    teamId: claims["https://slack.com/team_id"],
    userId: claims["https://slack.com/user_id"],
  }));
