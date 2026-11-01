import { Config, Context, Layer, Option, Redacted } from "effect";

export interface SlackConfigShape {
  readonly apiUrl: string;
  readonly appId: Option.Option<string>;
  readonly appListed: boolean;
  readonly appToken: Option.Option<Redacted.Redacted>;
  readonly botToken: Option.Option<Redacted.Redacted>;
  readonly canvasRichWrites: boolean;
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
    appId: Config.option(Config.string("SLACK_APP_ID")).pipe(
      Config.map(Option.filter((value) => value.length > 0))
    ),
    appListed: Config.boolean("SLACK_APP_LISTED").pipe(
      Config.withDefault(false)
    ),
    appToken: nonEmpty("SLACK_APP_TOKEN"),
    botToken: nonEmpty("SLACK_BOT_TOKEN"),
    canvasRichWrites: Config.boolean("SLACK_CANVAS_RICH_WRITES").pipe(
      Config.withDefault(false)
    ),
    signingSecret: nonEmpty("SLACK_SIGNING_SECRET"),
    socketMode: Config.boolean("SLACK_SOCKET_MODE").pipe(
      Config.withDefault(false)
    ),
  })
);
