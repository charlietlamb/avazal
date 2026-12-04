import { optionalRedacted, optionalString } from "@avazal/config";
import { Config, Context, Layer, Option, type Redacted } from "effect";

export interface GoogleSignIn {
  readonly clientId: string;
  readonly clientSecret: Redacted.Redacted<string>;
  readonly redirectUri?: string | undefined;
}

export interface AccountsConfigShape {
  readonly google: GoogleSignIn | undefined;
  readonly secret: Redacted.Redacted<string>;
  readonly trustedOrigins: readonly string[];
  readonly url: string;
}

export class AccountsConfig extends Context.Tag(
  "@avazal/accounts/AccountsConfig"
)<AccountsConfig, AccountsConfigShape>() {}

export interface AccountsDefaults {
  readonly trustedOrigins: readonly string[];
  readonly url: string;
}

const originList = Config.string("AUTH_TRUSTED_ORIGINS").pipe(
  Config.map((value) =>
    value
      .split(",")
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0)
  )
);

const google = Config.all({
  clientId: optionalString("GOOGLE_CLIENT_ID"),
  clientSecret: optionalRedacted("GOOGLE_CLIENT_SECRET"),
  redirectUri: optionalString("GOOGLE_REDIRECT_URI"),
}).pipe(
  Config.map(({ clientId, clientSecret, redirectUri }) =>
    Option.getOrUndefined(
      Option.map(
        Option.all({ clientId, clientSecret }),
        (credentials): GoogleSignIn => ({
          ...credentials,
          redirectUri: Option.getOrUndefined(redirectUri),
        })
      )
    )
  )
);

export const accountsConfig = (defaults: AccountsDefaults) =>
  Config.all({
    secret: Config.redacted("BETTER_AUTH_SECRET"),
    url: Config.string("BETTER_AUTH_URL").pipe(
      Config.withDefault(defaults.url)
    ),
    trustedOrigins: originList.pipe(
      Config.withDefault(defaults.trustedOrigins)
    ),
    google,
  });

export const accountsConfigLayer = (defaults: AccountsDefaults) =>
  Layer.effect(AccountsConfig, accountsConfig(defaults));
