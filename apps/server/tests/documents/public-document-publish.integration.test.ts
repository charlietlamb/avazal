import { expect } from "bun:test";
import { PublicDocument } from "@avazal/schema/public/documents";
import { it } from "@avazal/testing/effect-test";
import { Effect, Schema } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import { documentFixture } from "./document-feature-harness";

it.live(ApiHarness, 120_000)("public document publishing", (it) => {
  it.effect("accepts a retry key in HTTP headers or the legacy JSON body", () =>
    Effect.gen(function* () {
      const f = yield* documentFixture("public-publish");
      const drafted = yield* f.draft(f.document, "Initial\n\nPublished once");
      const created = yield* f.call("/v1/agents/keys", {
        method: "POST",
        body: JSON.stringify({
          name: "Publish test",
          scopes: ["documents:read", "documents:write"],
        }),
      });
      expect(created.status).toBe(201);
      const { secret } = yield* Schema.decodeUnknown(
        Schema.Struct({ secret: Schema.String })
      )(created.body);
      const call = yield* apiClient({ jar: { header: () => "" } });
      const request = (operation: string, body: object, key?: string) =>
        call(`/workspace/v1/documents.${operation}`, {
          method: "POST",
          headers: {
            authorization: `Bearer ${secret}`,
            ...(key === undefined ? {} : { "Idempotency-Key": key }),
          },
          body: JSON.stringify(body),
        });
      const body = {
        id: drafted.node.id,
        expectedGeneration: drafted.draft?.generation,
      };
      const key = "public-publish-retry";
      const publish = (fields: object = {}, header?: string) =>
        request("publish", { ...body, ...fields }, header);

      for (const invalid of [
        publish(),
        publish({ idempotencyKey: key }, ""),
        publish({}, "x".repeat(201)),
        publish({ idempotencyKey: "" }, key),
      ]) {
        expect(yield* invalid).toMatchObject({
          status: 400,
          body: { _tag: "HttpApiDecodeError" },
        });
      }
      expect(
        yield* publish({ idempotencyKey: "other-key" }, key)
      ).toMatchObject({
        status: 422,
        body: { _tag: "DocumentInvalid" },
      });

      const decodePublished = (response: { status: number; body: unknown }) =>
        Effect.gen(function* () {
          expect(response.status).toBe(200);
          const document = yield* Schema.decodeUnknown(PublicDocument)(
            response.body
          );
          expect(document.id).toBe(body.id);
          const operation = document.publish?.operation;
          if (!operation) {
            return yield* Effect.dieMessage(
              "Publish response is missing its operation"
            );
          }
          return operation;
        });
      const first = yield* decodePublished(yield* publish({}, key));
      expect(
        (yield* decodePublished(yield* publish({ idempotencyKey: key }, key)))
          .id
      ).toBe(first.id);

      for (const changed of [
        { expectedGeneration: 2 },
        { bodyWrite: "append-only" },
      ]) {
        expect(yield* publish(changed, key)).toMatchObject({
          status: 409,
          body: {
            _tag: "DocumentConflict",
            reason: "Idempotency key was used for another publish",
          },
        });
      }

      yield* f.process(first);
      const replay = yield* decodePublished(
        yield* publish({
          idempotencyKey: key,
          bodyWrite: "replace-document",
        })
      );
      expect(replay.id).toBe(first.id);
      expect(replay.state).toBe("verified");
      const mcp = yield* call("/workspace/mcp", {
        method: "POST",
        headers: {
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${secret}`,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "document",
            arguments: { action: "publish", ...body, idempotencyKey: key },
          },
        }),
      });
      expect(mcp.status).toBe(200);
      expect(mcp.body.result.isError).toBe(false);
      expect(JSON.parse(mcp.body.result.content[0].text)).toMatchObject({
        publish: { operation: replay },
      });
      const polled = yield* decodePublished(
        yield* request("get", {
          id: body.id,
          operationId: first.id,
        })
      );
      expect(polled).toEqual(replay);
      expect(yield* f.readRemote).toBe("Initial\n\nPublished once");
      expect(
        (yield* f.fake.requests()).filter(
          (request) =>
            request.method === "canvases.edit" &&
            request.params.canvas_id === f.fileId
        )
      ).toHaveLength(1);
    }).pipe(Effect.scoped)
  );
});
