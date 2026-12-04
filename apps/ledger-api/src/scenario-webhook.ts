import { EventStore, type Viewer } from "@avazal/ledger/store";
import { type Context, Effect } from "effect";
import type { ScenarioWebhookSources } from "./scenario-webhook-config";
import { decodeScenarioEvent } from "./scenario-webhook-payload";
import { readSignedScenarioWebhook } from "./scenario-webhook-signature";

export const scenarioWebhookPath = "/webhooks/in/";

export const makeScenarioWebhook =
  (
    sources: ScenarioWebhookSources,
    services: Context.Context<EventStore | Viewer>
  ) =>
  (request: Request, sourceId: string): Promise<Response> => {
    const secret = sources.get(sourceId);
    if (!secret) {
      return Promise.resolve(new Response(null, { status: 404 }));
    }
    if (request.method !== "POST") {
      return Promise.resolve(
        new Response(null, { status: 405, headers: { Allow: "POST" } })
      );
    }
    const mediaType = request.headers
      .get("content-type")
      ?.split(";", 1)[0]
      ?.trim()
      .toLowerCase();
    if (mediaType !== "application/json") {
      return Promise.resolve(new Response(null, { status: 415 }));
    }

    const append = Effect.gen(function* () {
      const body = yield* readSignedScenarioWebhook(request, secret);
      const event = yield* decodeScenarioEvent(body);
      const store = yield* EventStore;
      const result = yield* store.append(sourceId, [event]);
      return Response.json(result, { status: 202 });
    }).pipe(
      Effect.withSpan("ScenarioWebhook.append"),
      Effect.catchTags({
        Unauthorized: () => Effect.succeed(new Response(null, { status: 401 })),
        BadRequest: () => Effect.succeed(new Response(null, { status: 400 })),
        ScenarioWebhookBodyTooLarge: () =>
          Effect.succeed(new Response(null, { status: 413 })),
        StoreError: () => Effect.succeed(new Response(null, { status: 500 })),
      }),
      Effect.provide(services)
    );

    return Effect.runPromise(append, { signal: request.signal });
  };
