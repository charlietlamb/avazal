import { Config, Context, Layer, type Redacted } from "effect";

export interface AccountsConfigShape {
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

export const accountsConfig = (defaults: AccountsDefaults) =>
  Config.all({
    secret: Config.redacted("BETTER_AUTH_SECRET"),
    url: Config.string("BETTER_AUTH_URL").pipe(
      Config.withDefault(defaults.url)
    ),
    trustedOrigins: originList.pipe(
      Config.withDefault(defaults.trustedOrigins)
    ),
  });

export const accountsConfigLayer = (defaults: AccountsDefaults) =>
  Layer.effect(AccountsConfig, accountsConfig(defaults));
