import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { FetchHttpClient, HttpClient } from "@effect/platform";
import { Effect, Ref } from "effect";
import {
  makeWrites,
  type WriteDeps,
} from "../../src/provider/writes/slack-writes";

const CHANNEL = ExternalId.make("C1");
const SHARE_TS = "1793817904.503049";
const SELF = ExternalId.make("U0SELF");

const sendFiles = (visibleOn: number) =>
  Effect.gen(function* () {
    const lookups = new Map<string, number>();
    const flight = { now: 0, peak: 0 };
    const call: WriteDeps["call"] = (method, params) =>
      Effect.gen(function* () {
        if (method === "files.completeUploadExternal") {
          return { result: { files: [] }, self: SELF } as never;
        }
        const file = String(params.file);
        const seen = (lookups.get(file) ?? 0) + 1;
        lookups.set(file, seen);
        if (file !== "F1") {
          flight.now += 1;
          flight.peak = Math.max(flight.peak, flight.now);
          yield* Effect.sleep("20 millis");
          flight.now -= 1;
        }
        const shares =
          file !== "F1" || seen >= visibleOn
            ? { shares: { public: { [CHANNEL]: [{ ts: SHARE_TS }] } } }
            : {};
        return {
          result: { file: { id: file, ...shares } },
          self: SELF,
        } as never;
      });
    const writes = makeWrites({
      call,
      http: yield* HttpClient.HttpClient,
      titles: yield* Ref.make<ReadonlyMap<string, string>>(new Map()),
    });
    const sent = yield* writes.send(CHANNEL, {
      broadcast: false,
      content: { blocks: [] },
      fileIds: ["F1", "F2", "F3"].map((id) => ExternalId.make(id)),
    });
    return { sent, lookups, peak: flight.peak };
  }).pipe(Effect.provide(FetchHttpClient.layer), Effect.runPromise);

describe("sending files", () => {
  test("waits for a slow share instead of giving up after a few lookups", async () => {
    const { sent, lookups } = await sendFiles(10);
    expect(sent.messageId).toBe(ExternalId.make(SHARE_TS));
    expect(lookups.get("F1")).toBe(10);
  });

  test("looks up the other files at the same time", async () => {
    const { lookups, peak } = await sendFiles(1);
    expect(lookups.get("F2")).toBe(1);
    expect(lookups.get("F3")).toBe(1);
    expect(peak).toBe(2);
  });
});
