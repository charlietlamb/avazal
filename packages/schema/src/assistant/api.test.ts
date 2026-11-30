import { describe, expect, test } from "bun:test";
import { HttpApiSchema } from "@effect/platform";
import { SchemaAST } from "effect";
import { FeatureAccess } from "../api/workspace-features";
import { AssistantApi } from "./api";
import { TrackingNotFound, TrackingView } from "./tracking";

const claim = AssistantApi.endpoints.claimOwed;

describe("AssistantApi.claimOwed", () => {
  test("posts to the ask's claim path and answers with its tracking", () => {
    expect(claim.method).toBe("POST");
    expect(claim.path).toBe(
      "/v1/assistant/owed/:conversationId/:messageId/claim"
    );
    expect(claim.successSchema.ast).toBe(TrackingView.ast);
    expect(HttpApiSchema.getStatusSuccess(claim.successSchema)).toBe(200);
  });

  test("fails with TrackingNotFound as a 404", () => {
    expect(HttpApiSchema.getStatusError(TrackingNotFound)).toBe(404);
    const { ast } = claim.errorSchema;
    expect(SchemaAST.isUnion(ast) ? ast.types : [ast]).toContain(
      TrackingNotFound.ast
    );
  });

  test("sits behind the assistant feature", () => {
    expect([...AssistantApi.middlewares].map(({ key }) => key)).toContain(
      FeatureAccess("assistant").key
    );
  });
});
