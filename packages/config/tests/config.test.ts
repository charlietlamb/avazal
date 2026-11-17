import { describe, expect, test } from "bun:test";
import { ConfigProvider, Effect, Option, Redacted } from "effect";
import { awsClient, optionalRedacted, optionalString } from "../src/config";

const load = <A>(
  config: Effect.Effect<A, unknown>,
  env: Record<string, string>
) =>
  Effect.runSync(
    config.pipe(
      Effect.withConfigProvider(
        ConfigProvider.fromMap(new Map(Object.entries(env)))
      )
    )
  );

describe("config", () => {
  test("blank optional values read as none", () => {
    expect(load(optionalString("A"), { A: "  " })).toEqual(Option.none());
    expect(load(optionalString("A"), {})).toEqual(Option.none());
    expect(load(optionalString("A"), { A: "x" })).toEqual(Option.some("x"));
    const secret = load(optionalRedacted("B"), { B: "s" });
    expect(Option.map(secret, Redacted.value)).toEqual(Option.some("s"));
    expect(load(optionalRedacted("B"), { B: "" })).toEqual(Option.none());
  });

  test("aws clients share the region and read their own endpoint", () => {
    expect(load(awsClient("S3"), {})).toEqual({ region: "us-east-2" });
    expect(
      load(awsClient("SQS"), {
        AWS_REGION: "eu-west-1",
        AWS_ENDPOINT_URL_SQS: "http://localhost:4566",
        AWS_ENDPOINT_URL_S3: "http://other",
      })
    ).toEqual({ region: "eu-west-1", endpoint: "http://localhost:4566" });
    expect(
      load(awsClient("S3"), { AWS_ENDPOINT_URL_S3: "http://localhost:4566" })
    ).toEqual({
      region: "us-east-2",
      endpoint: "http://localhost:4566",
      forcePathStyle: true,
    });
  });
});
