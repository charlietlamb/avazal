import { Config, Context, Layer } from "effect";

export interface GmailConfigShape {
  readonly gmailApiUrl: string;
  readonly pubsubTopic: string;
}

export class GmailConfig extends Context.Tag("@avazal/gmail/GmailConfig")<
  GmailConfig,
  GmailConfigShape
>() {}

export const GmailConfigLive = Layer.effect(
  GmailConfig,
  Config.all({
    gmailApiUrl: Config.string("GMAIL_API_URL").pipe(
      Config.withDefault("https://gmail.googleapis.com")
    ),
    pubsubTopic: Config.string("GMAIL_PUBSUB_TOPIC"),
  })
);
