import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  HttpApiBuilder,
  HttpApp,
  type HttpRouter,
  HttpServer,
} from "@effect/platform";
import { Effect, Layer } from "effect";
import { errorEnvelope } from "../http/error-envelope";
import { AuthenticationLive } from "./authentication";
import { CalendarApiLive } from "./calendar";
import { ChangeRequestsApiLive } from "./change-requests";
import { ChatChannelsApiLive } from "./chat/channels";
import { ChatEventsApiLive } from "./chat/events";
import { ChatReadApiLive } from "./chat/messages/read";
import { ChatSavedApiLive } from "./chat/messages/saved";
import { ChatSearchApiLive } from "./chat/messages/search";
import { ChatWriteApiLive } from "./chat/messages/write";
import { NoticesApiLive } from "./chat/notices";
import { ChatPeopleApiLive } from "./chat/people";
import { RealtimeApiLive } from "./chat/realtime";
import { ChatSurfacesApiLive } from "./chat/surfaces";
import { ChatWorkspacesApiLive } from "./chat/workspaces";
import { ContactsApiLive } from "./contacts";
import { DocumentsApiLive } from "./documents";
import { LinksApiLive } from "./links";
import { AttachmentsApiLive } from "./mail/attachments";
import { ComposeApiLive } from "./mail/compose";
import { DraftsApiLive } from "./mail/drafts";
import { MailEventsApiLive } from "./mail/events";
import { ImagesApiLive } from "./mail/images";
import { InboxApiLive } from "./mail/inbox";
import { LabelsApiLive } from "./mail/labels";
import { OutboxApiLive } from "./mail/outbox";
import { RefsApiLive } from "./refs";
import { SchedulingApiLive } from "./scheduling";
import { BillingApiLive } from "./settings/billing";
import { MailSettingsApiLive } from "./settings/mail";
import { OrganizationApiLive } from "./settings/organization";
import { SendingHealthApiLive } from "./settings/sending-health";
import { WebhooksApiLive } from "./webhooks/google";
import { ChatWebhooksApiLive } from "./webhooks/slack";

const GroupsLive = Layer.mergeAll(
  DocumentsApiLive,
  InboxApiLive,
  LabelsApiLive,
  DraftsApiLive,
  ComposeApiLive,
  OutboxApiLive,
  AttachmentsApiLive,
  ImagesApiLive,
  MailEventsApiLive,
  MailSettingsApiLive,
  SendingHealthApiLive,
  OrganizationApiLive,
  BillingApiLive,
  ChangeRequestsApiLive,
  SchedulingApiLive,
  ContactsApiLive,
  CalendarApiLive,
  RefsApiLive,
  LinksApiLive,
  ChatWorkspacesApiLive,
  ChatReadApiLive,
  ChatPeopleApiLive,
  ChatChannelsApiLive,
  ChatSearchApiLive,
  ChatSavedApiLive,
  ChatSurfacesApiLive,
  ChatEventsApiLive,
  NoticesApiLive,
  ChatWriteApiLive,
  RealtimeApiLive,
  ChatWebhooksApiLive,
  WebhooksApiLive
);

const ApiLive = Layer.mergeAll(
  HttpApiBuilder.api(AvazalApi).pipe(
    Layer.provide(GroupsLive),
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
    return HttpApp.toWebHandlerRuntime(runtime)(errorEnvelope(app));
  }).pipe(Effect.provide(context));
});

export type ApiHandler = Effect.Effect.Success<typeof makeApiHandler>;
