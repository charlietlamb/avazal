import type { AgentAuthentication } from "@avazal/schema/public/agent-authentication";
import {
  API_REFERENCE_PATH,
  OPENAPI_PATH,
} from "@avazal/schema/public/endpoints";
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
import { PublicAccountsLive } from "./handlers/accounts";
import { PublicArtifactsLive } from "./handlers/artifacts";
import { PublicAsksLive } from "./handlers/asks";
import { PublicCommentsLive } from "./handlers/comments";
import { PublicConversationsLive } from "./handlers/conversations";
import { PublicDocumentsLive } from "./handlers/documents";
import { PublicEmojiLive } from "./handlers/emoji";
import { PublicEventsLive } from "./handlers/events";
import { PublicFilesLive } from "./handlers/files";
import { PublicInboxLive } from "./handlers/inbox";
import { PublicLinksLive } from "./handlers/links";
import { PublicListsLive } from "./handlers/lists";
import { PublicMeLive } from "./handlers/me";
import { PublicMessagesLive } from "./handlers/messages";
import { PublicNotificationsLive } from "./handlers/notifications";
import { PublicPeopleLive } from "./handlers/people";
import { PublicReactionsLive } from "./handlers/reactions";
import { PublicRunsLive } from "./handlers/runs";
import { PublicSearchLive } from "./handlers/search";
import { PublicSettingsLive } from "./handlers/settings";
import { PublicSharesLive } from "./handlers/shares";
import { PublicTasksLive } from "./handlers/tasks";
import { PublicTriggersLive } from "./handlers/triggers";
import { internalApiLayer } from "./internal-api";
import { PersonAuthenticationLive, personCalls } from "./person-calls";

const GroupsLive = Layer.mergeAll(
  PublicMeLive,
  PublicAccountsLive,
  PublicSettingsLive,
  PublicSearchLive,
  PublicInboxLive,
  PublicConversationsLive,
  PublicMessagesLive,
  PublicReactionsLive,
  PublicEmojiLive,
  PublicFilesLive,
  PublicPeopleLive,
  PublicListsLive,
  PublicTasksLive,
  PublicCommentsLive,
  PublicLinksLive,
  PublicSharesLive,
  PublicDocumentsLive,
  PublicEventsLive,
  PublicNotificationsLive,
  PublicTriggersLive,
  PublicRunsLive,
  PublicArtifactsLive,
  PublicAsksLive
);

const DocsLive = Layer.mergeAll(
  HttpApiBuilder.middlewareOpenApi({ path: OPENAPI_PATH }),
  HttpApiScalar.layer({ path: API_REFERENCE_PATH })
);

const publicApiLive = <R>(
  dashboard: HttpApp.Default,
  authentication: Layer.Layer<AgentAuthentication, never, R>
) =>
  Layer.mergeAll(
    DocsLive.pipe(
      Layer.provideMerge(
        HttpApiBuilder.api(PublicApi).pipe(
          Layer.provide(GroupsLive),
          Layer.provide(authentication),
          Layer.provide(internalApiLayer(dashboard))
        )
      )
    ),
    HttpServer.layerContext,
    HttpApiBuilder.Router.Live,
    HttpApiBuilder.Middleware.layer
  );

const webHandlerOf = <R>(
  dashboard: HttpApp.Default,
  authentication: Layer.Layer<AgentAuthentication, never, R>
) =>
  Effect.gen(function* () {
    const context = yield* Layer.build(
      publicApiLive(dashboard, authentication)
    );
    return yield* Effect.gen(function* () {
      const app = yield* HttpApiBuilder.httpApp;
      const runtime =
        yield* Effect.runtime<HttpRouter.HttpRouter.DefaultServices>();
      return HttpApp.toWebHandlerRuntime(runtime)(errorEnvelope(app));
    }).pipe(Effect.provide(context));
  });

export const makePublicApp = (dashboard: HttpApp.Default) =>
  webHandlerOf(dashboard, AgentAuthenticationLive);

export const makePersonCalls = (dashboard: HttpApp.Default) =>
  Effect.map(webHandlerOf(dashboard, PersonAuthenticationLive), personCalls);
