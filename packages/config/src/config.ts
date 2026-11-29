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

export const providerOriginZz = (name: string, production: string) =>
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
}

export const awsClient = (
  service: AwsService
): Config.Config<AwsClientOptions> =>
  Config.all({
    region: awsRegion,
    endpoint: optionalString(`AWS_ENDPOINT_URL_${service}`),
  }).pipe(
    Config.map(({ region, endpoint }) =>
      Option.match(endpoint, {
        onNone: () => ({ region }),
        onSome: (url) =>
          service === "S3"
            ? { region, endpoint: url, forcePathStyle: true }
            : { region, endpoint: url },
      })
    )
  );

export const attachmentsBucket = Config.string("ATTACHMENTS_BUCKET").pipe(
  Config.withDefault("mail-attachments")
);
