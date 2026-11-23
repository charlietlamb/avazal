import { expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { FetchHttpClient, HttpClient } from "@effect/platform";
import { Effect, Ref } from "effect";
import {
  makeWrites,
  type WriteDeps,
} from "../../src/provider/writes/slack-writes";

test("an upload target asks Slack for a URL sized to the file", async () => {
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  const call: WriteDeps["call"] = (method, params) => {
    calls.push({ method, params });
    return Effect.succeed({
      result: {
        upload_url: "https://files.slack.com/upload/v1/abc",
        file_id: "F42",
      },
      self: ExternalId.make("U0SELF"),
    } as never);
  };
  const target = await Effect.gen(function* () {
    const writes = makeWrites({
      call,
      http: yield* HttpClient.HttpClient,
      titles: yield* Ref.make<ReadonlyMap<string, string>>(new Map()),
    });
    return yield* writes.uploadTarget({ name: "clip.mov", length: 38_335_674 });
  }).pipe(Effect.provide(FetchHttpClient.layer), Effect.runPromise);
  expect(target).toEqual({
    fileId: ExternalId.make("F42"),
    uploadUrl: "https://files.slack.com/upload/v1/abc",
  });
  expect(calls).toEqual([
    {
      method: "files.getUploadURLExternal",
      params: {
        filename: "clip.mov",
        length: 38_335_674,
        snippet_type: undefined,
      },
    },
  ]);
});
