import { expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Schema } from "effect";
import {
  makeSurfaces,
  type SurfaceDeps,
} from "../../src/provider/reads/slack-surfaces";

const list = ExternalId.make("F1");
const target = ExternalId.make("Rec12");
const schema = [{ id: "Col1", key: "done", type: "checkbox" }];
const record = {
  id: target,
  fields: [{ column_id: "Col1", key: "done", checkbox: true }],
};

const RESPONSES: Record<string, unknown> = {
  "files.info": {
    file: { id: "F1", filetype: "list", list_metadata: { schema } },
  },
  "slackLists.items.info": { list: { list_metadata: { schema } }, record },
};

const setup = () => {
  const methods: string[] = [];
  const call: SurfaceDeps["call"] = (method, _params, decoded) =>
    Effect.gen(function* () {
      methods.push(method);
      return {
        result: yield* Schema.decodeUnknown(decoded)(
          RESPONSES[method] ?? {}
        ).pipe(Effect.orDie),
        self: ExternalId.make("U1"),
      };
    });
  return {
    methods,
    surfaces: makeSurfaces({
      call,
      download: () => Effect.succeed(""),
      listed: true,
    }),
  };
};

const check = {
  fieldId: "Col1",
  value: { _tag: "Checkbox" as const, checked: true },
};

test("an update reads back only its own row and reuses the list schema", async () => {
  const { surfaces, methods } = setup();
  const [first] = await Effect.runPromise(
    Effect.all([
      surfaces.updateTask(list, target, check),
      surfaces.updateTask(list, target, check),
    ])
  );
  expect(first.id).toBe(target);
  expect(methods).toEqual([
    "files.info",
    "slackLists.items.update",
    "slackLists.items.info",
    "slackLists.items.update",
    "slackLists.items.info",
  ]);
});
