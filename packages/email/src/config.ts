import type { Redacted } from "effect";
import {
  Config,
  Context,
  Redacted as EffectRedacted,
  Layer,
  Option,
} from "effect";

export interface EmailConfigShape {
  readonly apiKey: Option.Option<Redacted.Redacted<string>>;
  readonly appName: string;
  readonly from: string;
}

export class EmailConfig extends Context.Tag("@avazal/email/EmailConfig")<
  EmailConfig,
  EmailConfigShape
>() {}

const optionalSecret = Config.option(Config.redacted("RESEND_API_KEY")).pipe(
  Config.map(
    Option.filter((value) => EffectRedacted.value(value).trim().length > 0)
  )
);

export const EmailConfigLive = Layer.effect(
  EmailConfig,
  Config.all({
    apiKey: optionalSecret,
    appName: Config.string("EMAIL_APP_NAME").pipe(Config.withDefault("Avazal")),
    from: Config.string("EMAIL_FROM").pipe(
      Config.withDefault("Avazal <onboarding@resend.dev>")
    ),
  })
);
