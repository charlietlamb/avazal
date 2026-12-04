import { optionalRedacted, optionalString } from "@avazal/config";
import {
  type PublicOrigins,
  PublicOriginsConfig,
} from "@avazal/schema/public/origins";
import { slackApiUrl } from "@avazal/slack/config";
import { Config, Context, Layer, Option, type Redacted } from "effect";
import { SLACK_OPENID_DISCOVERY_URL } from "./connections/slack-signin-claims";

const DEV_ORIGINS: readonly string[] = [
  "http://localhost:3005",
  "http://localhost:3007",
];

const oauthProvider = (prefix: string) =>
  Config.all({
    clientId: optionalString(`${prefix}_CLIENT_ID`),
    clientSecret: optionalRedacted(`${prefix}_CLIENT_SECRET`),
  }).pipe(Config.map(Option.all));

export interface OAuthProviderCredentials {
  readonly clientId: string;
  readonly clientSecret: Redacted.Redacted<string>;
}

export interface GithubConnectConfig extends OAuthProviderCredentials {
  readonly redirectUrl?: string | undefined;
}

export interface GmailOAuthConfig extends OAuthProviderCredentials {
  readonly authorizationUrl: string;
  readonly tokenUrl: string;
  readonly userInfoUrl: string;
}

export interface SlackOAuthConfig extends OAuthProviderCredentials {
  readonly apiUrl: string;
  readonly authorizationUrl: string;
  readonly openIdDiscoveryUrl?: string | undefined;
  readonly redirectUrl?: string | undefined;
  readonly tokenUrl: string;
}

export interface AuthConfigShape {
  readonly github: OAuthProviderCredentials | undefined;
  readonly githubConnect?: GithubConnectConfig | undefined;
  readonly gmail: GmailOAuthConfig | undefined;
  readonly google: OAuthProviderCredentials | undefined;
  readonly origins: PublicOrigins;
  readonly secret: Redacted.Redacted<string>;
  readonly slack?: SlackOAuthConfig | undefined;
  readonly trustedOrigins: readonly string[];
  readonly url: string;
}

export class AuthConfig extends Context.Tag("@avazal/auth/AuthConfig")<
  AuthConfig,
  AuthConfigShape
>() {}

const gmailEndpoints = Config.all({
  authorizationUrl: Config.string("GMAIL_AUTHORIZATION_URL").pipe(
    Config.withDefault("https://accounts.google.com/o/oauth2/v2/auth")
  ),
  tokenUrl: Config.string("GMAIL_TOKEN_URL").pipe(
    Config.withDefault("https://oauth2.googleapis.com/token")
  ),
  userInfoUrl: Config.string("GMAIL_USERINFO_URL").pipe(
    Config.withDefault("https://openidconnect.googleapis.com/v1/userinfo")
  ),
});

const slackEndpoints = Config.all({
  apiUrl: slackApiUrl,
  authorizationUrl: Config.string("SLACK_AUTHORIZATION_URL").pipe(
    Config.withDefault("https://slack.com/oauth/v2/authorize")
  ),
  tokenUrl: Config.string("SLACK_TOKEN_URL").pipe(
    Config.withDefault("https://slack.com/api/oauth.v2.access")
  ),
  openIdDiscoveryUrl: Config.string("SLACK_OPENID_DISCOVERY_URL").pipe(
    Config.withDefault(SLACK_OPENID_DISCOVERY_URL)
  ),
  redirectUrl: optionalString("SLACK_REDIRECT_URL").pipe(
    Config.map(Option.getOrUndefined)
  ),
});

export const AuthConfigLive = Layer.effect(
  AuthConfig,
  Config.all({
    secret: Config.redacted("BETTER_AUTH_SECRET"),
    url: Config.string("BETTER_AUTH_URL").pipe(
      Config.withDefault("http://localhost:3005")
    ),
    trustedOrigins: Config.string("AUTH_TRUSTED_ORIGINS").pipe(
      Config.map((value) =>
        value
          .split(",")
          .map((origin) => origin.trim())
          .filter((origin) => origin.length > 0)
      ),
      Config.withDefault(DEV_ORIGINS)
    ),
    github: oauthProvider("GITHUB").pipe(Config.map(Option.getOrUndefined)),
    githubConnect: Config.all({
      credentials: oauthProvider("GITHUB_APP"),
      redirectUrl: optionalString("GITHUB_APP_REDIRECT_URL"),
    }).pipe(
      Config.map(({ credentials, redirectUrl }) =>
        Option.getOrUndefined(
          Option.map(credentials, (value) => ({
            ...value,
            redirectUrl: Option.getOrUndefined(redirectUrl),
          }))
        )
      )
    ),
    google: oauthProvider("GOOGLE").pipe(Config.map(Option.getOrUndefined)),
    origins: PublicOriginsConfig,
    gmail: Config.all({
      credentials: oauthProvider("GOOGLE"),
      endpoints: gmailEndpoints,
    }).pipe(
      Config.map(({ credentials, endpoints }) =>
        Option.getOrUndefined(
          Option.map(credentials, (value) => ({ ...value, ...endpoints }))
        )
      )
    ),
    slack: Config.all({
      credentials: oauthProvider("SLACK"),
      endpoints: slackEndpoints,
    }).pipe(
      Config.map(({ credentials, endpoints }) =>
        Option.getOrUndefined(
          Option.map(credentials, (value) => ({ ...value, ...endpoints }))
        )
      )
    ),
  })
);
