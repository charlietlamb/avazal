import { describe, expect, test } from "bun:test";
import { RUN_STATUS_PATH } from "@avazal/schema/public/endpoints";
import { specOf, titleOf } from "./spec";

describe("API reference pages", () => {
  const operations = Object.values(specOf().paths).flatMap((item) =>
    Object.values(item)
  );

  test("every operation has its own short title", () => {
    const titles = operations.map(({ operationId }) => titleOf(operationId));
    expect(new Set(titles).size).toBe(titles.length);
    expect(titles.filter((title) => title.split(" ").length > 3)).toEqual([]);
  });

  test("run creation advertises opt-in polling and retains its original response", () => {
    const { paths } = specOf();
    const create = paths["/v1/runs.create"]?.post;
    expect(create).toMatchObject({
      parameters: [
        expect.objectContaining({
          name: "prefer",
          in: "header",
          required: false,
        }),
      ],
      responses: {
        200: {
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AskTracking" },
            },
          },
        },
        202: { headers: { Location: { schema: { format: "uri-reference" } } } },
      },
    });
    expect(paths[RUN_STATUS_PATH]?.get).toMatchObject({
      operationId: "runs.status",
      parameters: [
        expect.objectContaining({ name: "runId", in: "query", required: true }),
      ],
      security: [{ apiKey: [] }, { bearer: [] }],
    });
  });

  test("titles name the verb and the concept", () => {
    expect(titleOf("messages.list")).toBe("List Messages");
    expect(titleOf("people.get")).toBe("Get Person");
    expect(titleOf("events.find_time")).toBe("Find Time");
  });
});
