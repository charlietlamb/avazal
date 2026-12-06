import {
  optionalRedacted,
  optionalString,
  slackApiUrl,
} from "@avazal/config";
import { Config, Context, Layer, type Option, type Redacted } from "effect";

export interface SlackConfigShape {
  readonly apiUrl: string;
  readonly appId: Option.Option<string>;
  readonly appListed: boolean;
  readonly appToken: Option.Option<Redacted.Redacted>;
  readonly canvasRichWrites: boolean;
  readonly signingSecret: Option.Option<Redacted.Redacted>;
  readonly socketMode: boolean;
}

export class SlackConfig extends Context.Tag("@avazal/slack/SlackConfig")<
  SlackConfig,
  SlackConfigShape
>() {}

const flag = (name: string) =>
  Config.boolean(name).pipe(Config.withDefault(false));

export const SlackConfigLive = Layer.effect(
  SlackConfig,
  Config.all({
    apiUrl: slackApiUrl,
    appId: optionalString("SLACK_APP_ID"),
    appListed: flag("SLACK_APP_LISTED"),
    appToken: optionalRedacted("SLACK_APP_TOKEN"),
    canvasRichWrites: flag("SLACK_CANVAS_RICH_WRITES"),
    signingSecret: optionalRedacted("SLACK_SIGNING_SECRET"),
    socketMode: flag("SLACK_SOCKET_MODE"),
  })
);
