import { Config, Context, Layer, Option, Redacted } from "effect";

export interface SlackConfigShape {
  readonly apiUrl: string;
  readonly appListed: boolean;
  readonly appToken: Option.Option<Redacted.Redacted>;
  readonly signingSecret: Option.Option<Redacted.Redacted>;
  readonly socketMode: boolean;
}

export class SlackConfig extends Context.Tag("@avazal/slack/SlackConfig")<
  SlackConfig,
  SlackConfigShape
>() {}

const nonEmpty = (name: string) =>
  Config.option(Config.redacted(name)).pipe(
    Config.map(Option.filter((value) => Redacted.value(value).length > 0))
  );

export const SlackConfigLive = Layer.effect(
  SlackConfig,
  Config.all({
    apiUrl: Config.string("SLACK_API_URL").pipe(
      Config.withDefault("https://slack.com/api")
    ),
    appListed: Config.boolean("SLACK_APP_LISTED").pipe(
      Config.withDefault(false)
    ),
    appToken: nonEmpty("SLACK_APP_TOKEN"),
    signingSecret: nonEmpty("SLACK_SIGNING_SECRET"),
    socketMode: Config.boolean("SLACK_SOCKET_MODE").pipe(
      Config.withDefault(false)
    ),
  })
);
