import { expect, test } from "bun:test";
import { CryptoMemoryLive } from "@avazal/crypto/layers";
import { Effect, Either, Logger, Stream } from "effect";
import { FilesError } from "files-sdk";
import { makeDocumentContentStore } from "../src/repositories/content-store";

const s3Error = (name: string, httpStatusCode: number) =>
  Object.assign(new Error(name), { name, $metadata: { httpStatusCode } });

const failing = (error: unknown) => ({
  upload: () => Promise.reject(error),
  download: () => Promise.reject(error),
  delete: () => Promise.reject(error),
  list: () => Promise.reject(error),
});

const logsOf = (error: unknown) =>
  Effect.gen(function* () {
    const lines: string[] = [];
    const store = yield* makeDocumentContentStore(failing(error) as never);
    const capture = Logger.replace(
      Logger.defaultLogger,
      Logger.map(Logger.logfmtLogger, (line) => lines.push(line))
    );
    const results = yield* Effect.all(
      [
        store.get("org/o/documents/d/revisions/r/body.enc"),
        store.put("o", "org/o/documents/d/revisions/r/body.enc", "# Hi"),
        Stream.runDrain(store.revisionKeys("o", new Date(0))),
      ].map(Effect.either)
    ).pipe(Effect.provide(capture));
    yield* store.remove("org/o/k").pipe(Effect.provide(capture));
    return { lines, results };
  }).pipe(Effect.provide(CryptoMemoryLive), Effect.runPromise);

test("storage failures log the underlying S3 error and status", async () => {
  const { lines, results } = await logsOf(
    new FilesError("Unauthorized", "denied", s3Error("AccessDenied", 403))
  );
  expect(lines).toHaveLength(4);
  for (const line of lines) {
    expect(line).toContain("storageCode=Unauthorized");
    expect(line).toContain("s3Error=AccessDenied");
    expect(line).toContain("s3Status=403");
  }
  for (const result of results) {
    expect(Either.isLeft(result) && result.left._tag).toBe(
      "DocumentStorageFailed"
    );
  }
});

test("a missing object reports NoSuchKey and reads as not found", async () => {
  const { lines, results } = await logsOf(
    new FilesError("NotFound", "missing", s3Error("NoSuchKey", 404))
  );
  expect(lines[0]).toContain("s3Error=NoSuchKey");
  expect(lines[0]).toContain("s3Status=404");
  expect(
    results.map((result) => Either.isLeft(result) && result.left._tag)
  ).toEqual([
    "DocumentNotFound",
    "DocumentStorageFailed",
    "DocumentStorageFailed",
  ]);
});

test("errors without an S3 response keep the files code only", async () => {
  const { lines } = await logsOf(
    new FilesError("Provider", "slow", undefined, { timedOut: true })
  );
  expect(lines[0]).toContain("storageCode=Provider");
  expect(lines[0]).not.toContain("s3Error");
});
