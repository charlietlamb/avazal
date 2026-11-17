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
import { redactingTracer } from "./redacting-tracer";

const axiomConfig = Config.all({
  token: optionalRedacted("AXIOM_TOKEN"),
  url: Config.string("AXIOM_URL").pipe(
    Config.withDefault("https://api.axiom.co")
  ),
  tracesDataset: Config.string("AXIOM_TRACES_DATASET").pipe(
    Config.withDefault("avazal-prod-traces")
  ),
  logsDataset: Config.string("AXIOM_LOGS_DATASET").pipe(
    Config.withDefault("avazal-prod-logs")
  ),
  serviceName: Config.string("OTEL_SERVICE_NAME").pipe(
    Config.withDefault("avazal-server")
  ),
  revision: optionalString("BUILD_REVISION"),
});

type AxiomConfig = Config.Config.Success<typeof axiomConfig>;

const ensureDataset = (base: string, name: string) =>
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient;
    const response = yield* HttpClientRequest.post(`${base}/v2/datasets`).pipe(
      HttpClientRequest.bodyUnsafeJson({ name, kind: "axiom:events:v1" }),
      client.execute
    );
    if (response.status !== 200 && response.status !== 409) {
      yield* Effect.logWarning("axiom dataset not created").pipe(
        Effect.annotateLogs({ dataset: name, status: response.status })
      );
    }
  }).pipe(
    Effect.timeout("10 seconds"),
    Effect.catchAll((error) =>
      Effect.logWarning("axiom dataset not created").pipe(
        Effect.annotateLogs({ dataset: name, error: error._tag })
      )
    )
  );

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
      yield* Effect.all(
        [config.tracesDataset, config.logsDataset].map((name) =>
          ensureDataset(config.url, name)
        ),
        { concurrency: "unbounded", discard: true }
      );
      const tracer = yield* OtlpTracer.make({
        url: `${config.url}/v1/traces`,
        ...exportTo(config.tracesDataset),
      });
      const logger = yield* OtlpLogger.make({
        url: `${config.url}/v1/logs`,
        ...exportTo(config.logsDataset),
      });
      return Layer.merge(
        Layer.setTracer(redactingTracer(tracer)),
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
