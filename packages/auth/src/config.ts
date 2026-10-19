import {
  Config,
  Context,
  Redacted as EffectRedacted,
  Layer,
  Option,
} from "effect";
import type { Redacted } from "effect/Redacted";

const oauthProvider = (prefix: string) =>
  Config.all({
    clientId: Config.string(`${prefix}_CLIENT_ID`),
    clientSecret: Config.redacted(`${prefix}_CLIENT_SECRET`),
  }).pipe(
    Config.option,
    Config.map(
      Option.filter(
        ({ clientId, clientSecret }) =>
          clientId.trim().length > 0 &&
          EffectRedacted.value(clientSecret).trim().length > 0
      )
    )
  );

export interface OAuthProviderCredentials {
  readonly clientId: string;
  readonly clientSecret: Redacted<string>;
}

export interface GmailOAuthConfig extends OAuthProviderCredentials {
  readonly authorizationUrl: string;
  readonly tokenUrl: string;
  readonly userInfoUrl: string;
}

export interface AuthConfigShape {
  readonly github: OAuthProviderCredentials | undefined;
  readonly gmail: GmailOAuthConfig | undefined;
  readonly google: OAuthProviderCredentials | undefined;
  readonly secret: Redacted<string>;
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

export const AuthConfigLive = Layer.effect(
  AuthConfig,
  Config.all({
    secret: Config.redacted("BETTER_AUTH_SECRET"),
    url: Config.string("BETTER_AUTH_URL").pipe(
      Config.withDefault("http://127.0.0.1:3003")
    ),
    trustedOrigins: Config.string("AUTH_TRUSTED_ORIGINS").pipe(
      Config.map((value) =>
        value
          .split(",")
          .map((origin) => origin.trim())
          .filter((origin) => origin.length > 0)
      ),
      Config.withDefault<readonly string[]>(["http://localhost:3005"])
    ),
    github: oauthProvider("GITHUB").pipe(Config.map(Option.getOrUndefined)),
    google: oauthProvider("GOOGLE").pipe(Config.map(Option.getOrUndefined)),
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
  })
);
