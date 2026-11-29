import { optionalRedacted, optionalString } from "@avazal/config";
import { redactingForExport } from "@avazal/crypto/log-redaction";
import {
  OtlpLogger,
  OtlpSerialization,
  OtlpTracer,
} from "@effect/opentelemetry";
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
} from "@effect/platform";
import { Config, Effect, Layer, Logger, Option, type Redacted } from "effect";
import { PerfTracerLive } from "../dev/perf-tracer";
import { quietTracer } from "./quiet-spans";
import { redactingTracer } from "./redacting-tracer";

const stage = Config.string("NODE_ENV").pipe(
  Config.withDefault("development"),
  Config.map((env) => (env === "production" ? "prod" : "dev"))
);
const dataset = (name: string, kind: string) =>
  Config.string(name).pipe(
    Config.orElse(() => Config.map(stage, (value) => `avazal-${value}-${kind}`))
  );

const axiomConfig = Config.all({
  token: optionalRedacted("AXIOM_TOKEN"),
  url: Config.string("AXIOM_URL").pipe(
    Config.withDefault("https://api.axiom.co")
  ),
  tracesDataset: dataset("AXIOM_TRACES_DATASET", "traces"),
  logsDataset: dataset("AXIOM_LOGS_DATASET", "logs"),
  serviceName: Config.string("OTEL_SERVICE_NAME").pipe(
    Config.withDefault("avazal-server")
  ),
  revision: optionalString("BUILD_REVISION"),
});

type AxiomConfig = Config.Config.Success<typeof axiomConfig>;

const axiomLayer = (config: AxiomConfig, token: Redacted.Redacted) => {
  const resource = {
    serviceName: config.serviceName,
    serviceVersion: Option.getOrUndefined(config.revision),
  };
  const exportTo = (dataset: string) => ({
    resource,
    headers: { "x-axiom-dataset": dataset },
  });
  return Layer.unwrapScoped(
    Effect.gen(function* () {
      const tracer = yield* OtlpTracer.make({
        url: `${config.url}/v1/traces`,
        ...exportTo(config.tracesDataset),
      });
      const logger = yield* OtlpLogger.make({
        url: `${config.url}/v1/logs`,
        ...exportTo(config.logsDataset),
      });
      return Layer.merge(
        Layer.setTracer(redactingTracer(quietTracer(tracer))),
        Logger.add(redactingForExport(logger))
      );
    })
  ).pipe(
    Layer.provide([
      OtlpSerialization.layerProtobuf,
      Layer.effect(
        HttpClient.HttpClient,
        HttpClient.HttpClient.pipe(
          Effect.map(
            HttpClient.mapRequest(HttpClientRequest.bearerToken(token))
          )
        )
      ).pipe(Layer.provide(FetchHttpClient.layer)),
    ])
  );
};

export const ObservabilityLive = Layer.unwrapEffect(
  Effect.map(axiomConfig, (config) =>
    Option.match(config.token, {
      onNone: () => PerfTracerLive,
      onSome: (token) => axiomLayer(config, token),
    })
  )
);
