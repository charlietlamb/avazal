import { AvazalApi } from "@avazal/schema/mail";
import {
  HttpApiBuilder,
  HttpApp,
  type HttpRouter,
  HttpServer,
} from "@effect/platform";
import { Effect, Layer } from "effect";
import { AuthenticationLive } from "./mail/authentication";
import { listEvents, streamEvents } from "./mail/events";
import { gmailPush } from "./webhooks/gmail";

const MailEventsLive = HttpApiBuilder.group(
  AvazalApi,
  "mailEvents",
  (handlers) =>
    handlers.handle("stream", streamEvents).handle("list", listEvents)
);

const WebhooksLive = HttpApiBuilder.group(AvazalApi, "webhooks", (handlers) =>
  handlers.handle("gmail", gmailPush)
);

const ApiLive = Layer.mergeAll(
  HttpApiBuilder.api(AvazalApi).pipe(
    Layer.provide(Layer.mergeAll(MailEventsLive, WebhooksLive)),
    Layer.provide(AuthenticationLive)
  ),
  HttpServer.layerContext,
  HttpApiBuilder.Router.Live,
  HttpApiBuilder.Middleware.layer
);

export const makeApiHandler = Effect.gen(function* () {
  const context = yield* Layer.build(ApiLive);
  return yield* Effect.gen(function* () {
    const app = yield* HttpApiBuilder.httpApp;
    const runtime =
      yield* Effect.runtime<HttpRouter.HttpRouter.DefaultServices>();
    return HttpApp.toWebHandlerRuntime(runtime)(app);
  }).pipe(Effect.provide(context));
});

export type ApiHandler = Effect.Effect.Success<typeof makeApiHandler>;
