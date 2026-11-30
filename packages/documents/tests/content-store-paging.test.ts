import { expect, test } from "bun:test";
import { CryptoMemoryLive } from "@avazal/crypto/layers";
import { Chunk, Effect, Stream } from "effect";
import type { ListOptions, ListResult } from "files-sdk";
import { makeDocumentContentStore } from "../src/repositories/content-store";

const file = (key: string, lastModified?: number) => ({
  key,
  size: 1,
  contentType: "application/octet-stream",
  lastModified,
});
const revision = (id: string, lastModified?: number) =>
  file(`org/o/documents/d/revisions/${id}/body.enc`, lastModified);

const pages: Record<string, ListResult> = {
  start: {
    items: [
      revision("old_one", 1000),
      file("org/o/documents/d/operations/op/plan.enc", 1000),
      revision("new_one", 5000),
    ],
    cursor: "second",
  },
  second: {
    items: [revision("old_two", 2000), revision("unknown_age")],
    cursor: "third",
  },
  third: { items: [revision("old_three", 3000)] },
};

const listing = () => {
  const calls: ListOptions[] = [];
  const files = {
    upload: () => Promise.reject(new Error("unused")),
    download: () => Promise.reject(new Error("unused")),
    delete: () => Promise.reject(new Error("unused")),
    list: (options: ListOptions = {}) => {
      calls.push(options);
      return Promise.resolve(pages[options.cursor ?? "start"]);
    },
  };
  return { calls, files: files as never };
};

const run = <A>(
  read: (
    keys: Stream.Stream<readonly string[], unknown>
  ) => Effect.Effect<A, unknown>
) => {
  const { calls, files } = listing();
  return Effect.gen(function* () {
    const store = yield* makeDocumentContentStore(files);
    const result = yield* read(store.revisionKeys("o", new Date(4000)));
    return { calls, result };
  }).pipe(Effect.provide(CryptoMemoryLive), Effect.runPromise);
};

test("revision keys follow the cursor and yield one filtered page per listing", async () => {
  const { calls, result } = await run(Stream.runCollect);
  expect(Chunk.toArray(result)).toEqual([
    ["org/o/documents/d/revisions/old_one/body.enc"],
    ["org/o/documents/d/revisions/old_two/body.enc"],
    ["org/o/documents/d/revisions/old_three/body.enc"],
  ]);
  expect(
    calls.map(({ cursor, prefix, limit }) => ({ cursor, prefix, limit }))
  ).toEqual([
    { cursor: undefined, prefix: "org/o/documents/", limit: 1000 },
    { cursor: "second", prefix: "org/o/documents/", limit: 1000 },
    { cursor: "third", prefix: "org/o/documents/", limit: 1000 },
  ]);
});

test("revision keys list the next page only when it is pulled", async () => {
  const { calls } = await run((keys) =>
    Stream.runCollect(Stream.take(keys, 1))
  );
  expect(calls).toHaveLength(1);
});
