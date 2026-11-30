import { Config, Option, Redacted } from "effect";

const filled = (value: string) => value.trim().length > 0;

export const optionalString = (name: string) =>
  Config.option(Config.string(name)).pipe(Config.map(Option.filter(filled)));

export const optionalRedacted = (name: string) =>
  Config.option(Config.redacted(name)).pipe(
    Config.map(Option.filter((value) => filled(Redacted.value(value))))
  );

const isOriginOf = (value: string, production: string) => {
  if (!URL.canParse(value)) {
    return false;
  }
  const url = new URL(value);
  return (
    value === url.origin &&
    (value === production ||
      (url.protocol === "http:" && url.hostname === "127.0.0.1"))
  );
};

export const providerOrigin = (name: string, production: string) =>
  Config.string(name).pipe(
    Config.withDefault(production),
    Config.validate({
      message: `${name} must be ${production} or loopback.`,
      validation: (value) => isOriginOf(value, production),
    })
  );

export const awsRegion = Config.string("AWS_REGION").pipe(
  Config.withDefault("us-east-2")
);

export type AwsService = "KMS" | "S3" | "SQS";

export interface AwsClientOptions {
  readonly endpoint?: string;
  readonly forcePathStyle?: boolean;
  readonly region: string;
  readonly requestHandler: {
    readonly connectionTimeout: number;
    readonly requestTimeout: number;
    readonly throwOnRequestTimeout: boolean;
  };
}

const AWS_CONNECTION_TIMEOUT_MS = 3000;

const AWS_REQUEST_TIMEOUT_MS: Record<AwsService, number> = {
  KMS: 5000,
  S3: 30_000,
  SQS: 30_000,
};

export const awsClient = (
  service: AwsService
): Config.Config<AwsClientOptions> =>
  Config.all({
    region: awsRegion,
    endpoint: optionalString(`AWS_ENDPOINT_URL_${service}`),
  }).pipe(
    Config.map(({ region, endpoint }) => ({
      region,
      requestHandler: {
        connectionTimeout: AWS_CONNECTION_TIMEOUT_MS,
        requestTimeout: AWS_REQUEST_TIMEOUT_MS[service],
        throwOnRequestTimeout: true,
      },
      ...Option.match(endpoint, {
        onNone: () => ({}),
        onSome: (url) =>
          service === "S3"
            ? { endpoint: url, forcePathStyle: true }
            : { endpoint: url },
      }),
    }))
  );

export const attachmentsBucket = Config.string("ATTACHMENTS_BUCKET").pipe(
  Config.withDefault("mail-attachments")
);
