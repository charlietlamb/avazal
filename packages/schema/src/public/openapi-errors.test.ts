import { expect, test } from "bun:test";
import { OpenApi } from "@effect/platform";
import { PublicApi } from "./public-api";

test("public OpenAPI describes the code on tagged errors with messages", () => {
  const { paths, components } = OpenApi.fromApi(PublicApi);
  for (const tag of ["KeyRequired", "HttpApiDecodeError", "InvalidId"]) {
    expect(components.schemas[tag]).toMatchObject({
      properties: {
        _tag: { enum: [tag] },
        code: { enum: [tag] },
      },
      required: expect.arrayContaining(["_tag", "message", "code"]),
    });
  }
  expect(components.schemas.FeatureOff).toMatchObject({
    properties: { code: { enum: ["FeatureOff"] } },
  });
  expect(components.schemas.FeatureOff).not.toMatchObject({
    required: expect.arrayContaining(["code"]),
  });
  for (const name of ["Issue", "NotFound", "PublicGithubResult"]) {
    expect(components.schemas[name]).not.toHaveProperty("properties.code");
  }
  const responses = paths["/workspace/v1/me.get"]?.post?.responses;
  expect(responses?.[500]?.content?.["application/json"]?.schema).toEqual({
    $ref: "#/components/schemas/ServerError",
  });
  expect(components.schemas.ServerError).toMatchObject({
    properties: { code: { enum: ["ServerError"] } },
  });
  expect(
    responses?.[503]?.content?.["application/json"]?.schema
  ).toHaveProperty("anyOf");
});
