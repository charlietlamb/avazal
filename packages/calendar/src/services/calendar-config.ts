import { optionalString } from "@avazal/config";
import { Config, Context, Duration, Layer, type Option } from "effect";

export interface CalendarConfigShape {
  readonly apiUrl: string;
  readonly requestTimeout: Duration.Duration;
  readonly webhookUrl: Option.Option<string>;
}

export class CalendarConfig extends Context.Tag(
  "@avazal/calendar/CalendarConfig"
)<CalendarConfig, CalendarConfigShape>() {}

export const CalendarConfigLive = Layer.effect(
  CalendarConfig,
  Config.all({
    apiUrl: Config.string("GOOGLE_CALENDAR_API_URL").pipe(
      Config.withDefault("https://www.googleapis.com")
    ),
    requestTimeout: Config.duration("GOOGLE_CALENDAR_REQUEST_TIMEOUT").pipe(
      Config.withDefault(Duration.seconds(30))
    ),
    webhookUrl: optionalString("GOOGLE_CALENDAR_WEBHOOK_URL"),
  })
);
