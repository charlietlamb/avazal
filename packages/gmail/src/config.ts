import { Config, Context, Duration, Layer } from "effect";

export interface GmailConfigShape {
  readonly gmailApiUrl: string;
  readonly pubsubTopic: string;
  readonly requestTimeout: Duration.Duration;
  readonly revokeUrl: string;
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
    pubsubTopic: Config.string("GMAIL_PUBSUB_TOPIC").pipe(
      Config.withDefault("")
    ),
    requestTimeout: Config.duration("GMAIL_REQUEST_TIMEOUT").pipe(
      Config.withDefault(Duration.seconds(30))
    ),
    revokeUrl: Config.string("GOOGLE_REVOKE_URL").pipe(
      Config.withDefault("https://oauth2.googleapis.com/revoke")
    ),
  })
);
