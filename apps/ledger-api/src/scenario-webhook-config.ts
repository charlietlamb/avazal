import { SourceId } from "@avazal/ledger/event";
import { Config, ConfigError, Either, Option, Redacted, Schema } from "effect";

const configKey = "LEDGER_SCENARIO_WEBHOOK_SOURCES";
const secretPrefix = "whsec_";
const SigningKey = Schema.compose(
  Schema.transform(
    Schema.String.pipe(Schema.startsWith(secretPrefix), Schema.maxLength(94)),
    Schema.String,
    {
      decode: (secret) => secret.slice(secretPrefix.length),
      encode: (secret) => `${secretPrefix}${secret}`,
    }
  ),
  Schema.Uint8ArrayFromBase64
).pipe(Schema.filter((key) => key.length >= 24 && key.length <= 64));

const Sources = Schema.Array(
  Schema.Struct({ sourceId: SourceId, secret: Schema.Redacted(SigningKey) })
).pipe(
  Schema.maxItems(32),
  Schema.filter(
    (sources) =>
      new Set(sources.map(({ sourceId }) => sourceId)).size === sources.length
  )
);

const decodeSources = Schema.decodeUnknownEither(Schema.parseJson(Sources), {
  onExcessProperty: "error",
});

export type ScenarioWebhookSources = ReadonlyMap<
  typeof SourceId.Type,
  Redacted.Redacted<typeof SigningKey.Type>
>;

export const scenarioWebhookSources = Config.option(
  Config.redacted(configKey)
).pipe(
  Config.mapOrFail((value) =>
    Option.match(value, {
      onNone: () => Either.right([]),
      onSome: (raw) =>
        decodeSources(Redacted.value(raw)).pipe(
          Either.mapLeft(() =>
            ConfigError.InvalidData(
              [configKey],
              "Expected up to 32 unique lab source IDs with whsec_ signing keys"
            )
          )
        ),
    })
  ),
  Config.map(
    (sources): ScenarioWebhookSources =>
      new Map(sources.map(({ sourceId, secret }) => [sourceId, secret]))
  )
);
