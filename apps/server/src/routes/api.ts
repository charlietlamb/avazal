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
import {
  applyThreadLabel,
  createLabel,
  listLabels,
  previewLabel,
  removeLabel,
  updateLabel,
} from "./mail/labels";
import { getThread, listThreads, setSenderOverride } from "./mail/threads";
import { gmailPush } from "./webhooks/gmail";

const InboxLive = HttpApiBuilder.group(AvazalApi, "inbox", (handlers) =>
  handlers
    .handle("threads", listThreads)
    .handle("thread", getThread)
    .handle("senderOverride", setSenderOverride)
);

const LabelsLive = HttpApiBuilder.group(AvazalApi, "labels", (handlers) =>
  handlers
    .handle("list", listLabels)
    .handle("create", createLabel)
    .handle("update", updateLabel)
    .handle("remove", removeLabel)
    .handle("preview", previewLabel)
    .handle("applyToThread", applyThreadLabel)
);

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
    Layer.provide(
      Layer.mergeAll(InboxLive, LabelsLive, MailEventsLive, WebhooksLive)
    ),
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
