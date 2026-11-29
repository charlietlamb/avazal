import { PublicApi } from "@avazal/schema/public/public-api";
import {
  HttpApiBuilder,
  HttpApiScalar,
  HttpApp,
  type HttpRouter,
  HttpServer,
} from "@effect/platform";
import { Effect, Layer } from "effect";
import { errorEnvelope } from "../http/error-envelope";
import { AgentAuthenticationLive } from "./agent-authentication";
import { PublicAmbientLive } from "./handlers/ambient";
import { PublicAssistantLive } from "./handlers/assistant/assistant";
import {
  PublicConversationsLive,
  PublicMessagesLive,
  PublicWorkspacesLive,
} from "./handlers/chat";
import { PublicInboxLive } from "./handlers/inbox";
import { PublicDraftsLive, PublicThreadsLive } from "./handlers/mail";
import { PublicRunsLive } from "./handlers/runs";
import { PublicTriggersLive } from "./handlers/triggers";
import {
  PublicCalendarsLive,
  PublicContactsLive,
  PublicDocumentsLive,
  PublicEventsLive,
  PublicMeLive,
  PublicSearchLive,
} from "./handlers/workspace";
import { internalApiLayer } from "./internal-api";

const GroupsLive = Layer.mergeAll(
  PublicMeLive,
  PublicInboxLive,
  PublicSearchLive,
  PublicThreadsLive,
  PublicDraftsLive,
  PublicWorkspacesLive,
  PublicConversationsLive,
  PublicMessagesLive,
  PublicEventsLive,
  PublicCalendarsLive,
  PublicContactsLive,
  PublicDocumentsLive,
  PublicRunsLive,
  PublicAmbientLive,
  PublicAssistantLive,
  PublicTriggersLive
);

const DocsLive = Layer.mergeAll(
  HttpApiBuilder.middlewareOpenApi({ path: "/v1/openapi.json" }),
  HttpApiScalar.layer({ path: "/v1/docs" })
);

const publicApiLive = (dashboard: HttpApp.Default) =>
  Layer.mergeAll(
    DocsLive.pipe(
      Layer.provideMerge(
        HttpApiBuilder.api(PublicApi).pipe(
          Layer.provide(GroupsLive),
          Layer.provide(AgentAuthenticationLive),
          Layer.provide(internalApiLayer(dashboard))
        )
      )
    ),
    HttpServer.layerContext,
    HttpApiBuilder.Router.Live,
    HttpApiBuilder.Middleware.layer
  );

export const makePublicApp = (dashboard: HttpApp.Default) =>
  Effect.gen(function* () {
    const context = yield* Layer.build(publicApiLive(dashboard));
    return yield* Effect.gen(function* () {
      const app = yield* HttpApiBuilder.httpApp;
      const runtime =
        yield* Effect.runtime<HttpRouter.HttpRouter.DefaultServices>();
      return HttpApp.toWebHandlerRuntime(runtime)(errorEnvelope(app));
    }).pipe(Effect.provide(context));
  });
