import { expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Schema } from "effect";
import {
  makeSurfaces,
  type SurfaceDeps,
} from "../../src/provider/reads/slack-surfaces";

const PAGES = 15;
const TARGET_PAGE = 12;
const list = ExternalId.make("F1");
const target = ExternalId.make(`Rec${TARGET_PAGE}`);

const listFile = {
  file: {
    id: "F1",
    filetype: "list",
    list_metadata: {
      schema: [{ id: "Col1", key: "done", type: "checkbox" }],
    },
  },
};

const itemPage = (page: number) => ({
  items: [
    {
      id: `Rec${page}`,
      fields: [{ column_id: "Col1", key: "done", checkbox: true }],
    },
  ],
  response_metadata: { next_cursor: page < PAGES ? `p${page + 1}` : "" },
});

const pageOf = (cursor: unknown) =>
  typeof cursor === "string" ? Number(cursor.slice(1)) : 1;

const setup = () => {
  const methods: string[] = [];
  const call: SurfaceDeps["call"] = (method, params, schema) =>
    Effect.gen(function* () {
      methods.push(method);
      const responses: Record<string, unknown> = {
        "files.info": listFile,
        "slackLists.items.list": itemPage(pageOf(params.cursor)),
      };
      const response = responses[method] ?? {};
      return {
        result: yield* Schema.decodeUnknown(schema)(response).pipe(
          Effect.orDie
        ),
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

test("an update to a row past the first thousand items finds the row and stops there", async () => {
  const { surfaces, methods } = setup();
  const task = await Effect.runPromise(
    surfaces.updateTask(list, target, {
      fieldId: "Col1",
      value: { _tag: "Checkbox", checked: true },
    })
  );
  expect(task.id).toBe(target);
  expect(
    methods.filter((method) => method === "slackLists.items.list")
  ).toHaveLength(TARGET_PAGE);
});
