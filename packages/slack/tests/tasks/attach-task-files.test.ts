import { expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Either, Schema } from "effect";
import {
  makeSurfaces,
  type SurfaceDeps,
} from "../../src/provider/reads/slack-surfaces";

const list = ExternalId.make("F1");
const item = ExternalId.make("Rec12");
const schema = [
  { id: "Col1", key: "notes", type: "rich_text" },
  { id: "Col2", key: "files", type: "attachment" },
  { id: "Col3", key: "estimate", type: "number" },
];
const record = {
  id: item,
  fields: [{ column_id: "Col2", key: "files", attachment: ["F0OLD"] }],
};
const PERMALINK = "https://acme.slack.com/files/U1/F0NEW/shot.png";

const RESPONSES: Record<string, unknown> = {
  "files.completeUploadExternal": { files: [{ id: "F0NEW" }] },
  "files.info": {
    file: { id: "F0NEW", title: "shot.png", permalink: PERMALINK },
  },
  "slackLists.items.info": { list: { list_metadata: { schema } }, record },
};

const setup = () => {
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  const call: SurfaceDeps["call"] = (method, params, decoded) =>
    Effect.gen(function* () {
      calls.push({ method, params: params as Record<string, unknown> });
      return {
        result: yield* Schema.decodeUnknown(decoded)(
          RESPONSES[method] ?? {}
        ).pipe(Effect.orDie),
        self: ExternalId.make("U1"),
      };
    });
  return {
    calls,
    surfaces: makeSurfaces({
      call,
      download: () => Effect.succeed(""),
      listed: true,
    }),
  };
};

test("attaching finishes the upload privately and keeps the item's existing files", async () => {
  const { surfaces, calls } = setup();
  await Effect.runPromise(
    surfaces.attachTaskFiles(list, item, {
      fieldId: "Col2",
      fileIds: [ExternalId.make("F0NEW")],
    })
  );
  expect(calls.map((entry) => entry.method)).toEqual([
    "slackLists.items.info",
    "files.completeUploadExternal",
    "slackLists.items.update",
    "slackLists.items.info",
  ]);
  const [, complete, update] = calls;
  expect(JSON.parse(String(complete?.params.files))).toEqual([{ id: "F0NEW" }]);
  expect(complete?.params.channel_id).toBeUndefined();
  expect(JSON.parse(String(update?.params.cells))).toEqual([
    { column_id: "Col2", attachment: ["F0OLD", "F0NEW"], row_id: item },
  ]);
});

test("a list without a Files field links the file at the end of the item's Context", async () => {
  const { surfaces, calls } = setup();
  await Effect.runPromise(
    surfaces.attachTaskFiles(list, item, {
      fieldId: "Col1",
      fileIds: [ExternalId.make("F0NEW")],
    })
  );
  expect(calls.map((entry) => entry.method)).toEqual([
    "slackLists.items.info",
    "files.completeUploadExternal",
    "files.info",
    "slackLists.items.update",
    "slackLists.items.info",
  ]);
  const cells = String(calls[3]?.params.cells);
  expect(cells).toContain(PERMALINK);
  expect(cells).toContain("shot.png");
});

test("a field that can't hold files is refused before anything is uploaded", async () => {
  const { surfaces, calls } = setup();
  const result = await Effect.runPromise(
    Effect.either(
      surfaces.attachTaskFiles(list, item, {
        fieldId: "Col3",
        fileIds: [ExternalId.make("F0NEW")],
      })
    )
  );
  expect(Either.isLeft(result)).toBe(true);
  expect(calls.map((entry) => entry.method)).toEqual(["slackLists.items.info"]);
});
