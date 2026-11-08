import {
  Config,
  Context,
  Duration,
  Layer,
  type Option,
  type Redacted,
} from "effect";

export const DEFAULT_WEB_RISK_TIMEOUT = Duration.seconds(3);

export interface WebRiskConfigShape {
  readonly apiKey: Option.Option<Redacted.Redacted>;
  readonly apiUrl: string;
  readonly timeout?: Duration.Duration;
}

export class WebRiskConfig extends Context.Tag(
  "@avazal/deliverability/WebRiskConfig"
)<WebRiskConfig, WebRiskConfigShape>() {}

export const WebRiskConfigLive = Layer.effect(
  WebRiskConfig,
  Config.all({
    apiUrl: Config.string("WEB_RISK_API_URL").pipe(
      Config.withDefault("https://webrisk.googleapis.com")
    ),
    apiKey: Config.option(Config.redacted("WEB_RISK_API_KEY")),
    timeout: Config.duration("WEB_RISK_TIMEOUT").pipe(
      Config.withDefault(DEFAULT_WEB_RISK_TIMEOUT)
    ),
  })
);
