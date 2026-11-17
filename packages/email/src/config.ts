import { optionalRedacted } from "@avazal/config";
import { Config, Context, Layer, type Option, type Redacted } from "effect";

export interface EmailConfigShape {
  readonly apiKey: Option.Option<Redacted.Redacted<string>>;
  readonly appName: string;
  readonly from: string;
}

export class EmailConfig extends Context.Tag("@avazal/email/EmailConfig")<
  EmailConfig,
  EmailConfigShape
>() {}

export const EmailConfigLive = Layer.effect(
  EmailConfig,
  Config.all({
    apiKey: optionalRedacted("RESEND_API_KEY"),
    appName: Config.string("EMAIL_APP_NAME").pipe(Config.withDefault("Avazal")),
    from: Config.string("EMAIL_FROM").pipe(
      Config.withDefault("Avazal <onboarding@resend.dev>")
    ),
  })
);
