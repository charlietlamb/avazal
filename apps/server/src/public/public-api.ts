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
import { PublicAmbientLive } from "./handlers/ambient";
import { PublicAsksLive } from "./handlers/asks";
import { PublicAssistantLive } from "./handlers/assistant/assistant";
import { PublicAttachmentsLive } from "./handlers/attachments";
import { PublicChannelsLive } from "./handlers/channels";
import { PublicConversationsLive, PublicWorkspacesLive } from "./handlers/chat";
import { PublicDocumentsLive } from "./handlers/documents";
import {
  PublicBookmarksLive,
  PublicFilesLive,
  PublicHuddlesLive,
  PublicPinsLive,
} from "./handlers/files";
import { PublicInboxLive } from "./handlers/inbox";
import { PublicLinearLive } from "./handlers/linear";
import { PublicListItemsLive } from "./handlers/list-items";
import { PublicDraftsLive, PublicThreadsLive } from "./handlers/mail";
import {
  PublicDraftingLive,
  PublicMailboxesLive,
} from "./handlers/mail-settings";
import { PublicMessageActionsLive } from "./handlers/message-actions";
import { PublicMessageListsLive } from "./handlers/message-lists";
import { PublicMessagesLive } from "./handlers/messages";
import { PublicOutboxLive } from "./handlers/outbox";
import {
  PublicPeopleLive,
  PublicProfileLive,
  PublicUsergroupsLive,
} from "./handlers/people";
import { PublicRefsLive } from "./handlers/refs";
import { PublicRunsLive } from "./handlers/runs";
import { PublicActivityLive, PublicLaterLive } from "./handlers/saved";
import {
  PublicAvailabilityLive,
  PublicMeetingsLive,
} from "./handlers/scheduling";
import { PublicSharesLive } from "./handlers/shares";
import { PublicCanvasesLive, PublicListsLive } from "./handlers/surfaces";
import { PublicTodosLive } from "./handlers/todos";
import { PublicTriggersLive } from "./handlers/triggers";
import { PublicWorkLive } from "./handlers/work";
import {
  PublicCalendarsLive,
  PublicContactsLive,
  PublicEventsLive,
  PublicMeLive,
  PublicSearchLive,
} from "./handlers/workspace";
import { internalApiLayer } from "./internal-api";
import { PersonAuthenticationLive, personCalls } from "./person-calls";

const GroupsLive = Layer.mergeAll(
  PublicMeLive,
  PublicInboxLive,
  PublicSearchLive,
  PublicRefsLive,
  PublicThreadsLive,
  PublicDraftsLive,
  PublicOutboxLive,
  PublicAttachmentsLive,
  PublicMailboxesLive,
  PublicDraftingLive,
  PublicWorkspacesLive,
  PublicConversationsLive,
  PublicChannelsLive,
  PublicMessagesLive,
  PublicMessageActionsLive,
  PublicMessageListsLive,
  PublicLaterLive,
  PublicActivityLive,
  PublicFilesLive,
  PublicPinsLive,
  PublicBookmarksLive,
  PublicHuddlesLive,
  PublicPeopleLive,
  PublicUsergroupsLive,
  PublicProfileLive,
  PublicListsLive,
  PublicListItemsLive,
  PublicTodosLive,
  PublicCanvasesLive,
  PublicEventsLive,
  PublicCalendarsLive,
  PublicAvailabilityLive,
  PublicMeetingsLive,
  PublicContactsLive,
  PublicDocumentsLive,
  PublicWorkLive,
  PublicLinearLive,
  PublicSharesLive,
  PublicRunsLive,
  PublicAsksLive,
  PublicAmbientLive,
  PublicAssistantLive,
  PublicTriggersLive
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
