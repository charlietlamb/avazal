import { afterAll, describe, expect, test } from "bun:test";
import { awsClient } from "@avazal/config";
import { AttachmentKey } from "@avazal/schema/mail/content/attachment";
import { HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import {
  ConfigProvider,
  Effect,
  Exit,
  Fiber,
  Option,
  TestClock,
  TestContext,
} from "effect";
import { s3Backend } from "../../src/services/attachments/s3-attachment-store";

const hung = Bun.serve({ port: 0, fetch: () => new Promise(() => undefined) });
afterAll(() => {
  hung.stop(true);
});

const client = new S3Client({
  ...Effect.runSync(
    awsClient("S3").pipe(
      Effect.withConfigProvider(
        ConfigProvider.fromMap(
          new Map([["AWS_ENDPOINT_URL_S3", hung.url.origin]])
        )
      )
    )
  ),
  credentials: { accessKeyId: "test", secretAccessKey: "test" },
});
afterAll(() => client.destroy());

const key = AttachmentKey.make("org/org_s3/att_hung");

describe("S3 against a hung endpoint", () => {
  test("the configured request handler fails a request that exceeds its timeout", async () => {
    const started = performance.now();
    const error = await client
      .send(new HeadObjectCommand({ Bucket: "attachments", Key: key }), {
        requestTimeout: 200,
      })
      .catch((cause: unknown) => cause);

    expect(error).toMatchObject({ name: "TimeoutError" });
    expect(performance.now() - started).toBeLessThan(5000);
  });

  test("an attachment read gives up after 30 s", () =>
    Effect.gen(function* () {
      const read = yield* Effect.fork(
        s3Backend(client, "attachments").head(key)
      );
      yield* TestClock.adjust("29 seconds");
      expect(Option.isNone(yield* Fiber.poll(read))).toBe(true);
      yield* TestClock.adjust("1 second");
      expect(Exit.isFailure(yield* Fiber.await(read))).toBe(true);
    }).pipe(Effect.provide(TestContext.TestContext), Effect.runPromise));
});
