import { MembershipLive } from "@avazal/auth/membership";
import { AvazalApi } from "@avazal/schema/avazal-api";
import {
  HttpApiBuilder,
  HttpApp,
  type HttpRouter,
  HttpServer,
} from "@effect/platform";
import { Effect, Layer } from "effect";
import { errorEnvelope } from "../http/error-envelope";
import { AuthenticationLive } from "./authentication";
import { CalendarLive } from "./calendar";
import { ChangeRequestsApiLive } from "./change-requests";
import { ChatChannelsLive } from "./chat/channels";
import { ChatEventsLive } from "./chat/events";
import { ChatPeopleLive } from "./chat/people";
import { ChatReadLive } from "./chat/read";
import { RealtimeLive } from "./chat/realtime";
import { ChatSavedLive } from "./chat/saved";
import { ChatSearchLive } from "./chat/search";
import { ChatSurfacesLive } from "./chat/surfaces";
import { ChatWorkspacesLive } from "./chat/workspaces";
import { ChatWriteLive } from "./chat/write";
import { ContactsLive } from "./contacts";
import { DocumentsApiLive } from "./documents";
import { LinksLive } from "./links";
import { AttachmentsLive } from "./mail/attachments";
import { ComposeLive } from "./mail/compose";
import { DraftsLive } from "./mail/drafts";
import { MailEventsLive } from "./mail/events";
import { ImagesLive } from "./mail/images";
import { InboxLive } from "./mail/inbox";
import { LabelsLive } from "./mail/labels";
import { OutboxLive } from "./mail/outbox";
import { RefsLive } from "./refs";
import { SchedulingLive } from "./scheduling";
import { BillingLive } from "./settings/billing";
import { MailSettingsLive } from "./settings/mail";
import { OrganizationLive } from "./settings/organization";
import { SendingHealthLive } from "./settings/sending-health";
import { WebhooksLive } from "./webhooks/google";
import { ChatWebhooksLive } from "./webhooks/slack";

const GroupsLive = Layer.mergeAll(
  DocumentsApiLive,
  InboxLive,
  LabelsLive,
  DraftsLive,
  ComposeLive,
  OutboxLive,
  AttachmentsLive,
  ImagesLive,
  MailEventsLive,
  MailSettingsLive,
  SendingHealthLive,
  OrganizationLive,
  BillingLive,
  ChangeRequestsApiLive,
  SchedulingLive,
  ContactsLive,
  CalendarLive,
  RefsLive,
  LinksLive,
  ChatWorkspacesLive,
  ChatReadLive,
  ChatPeopleLive,
  ChatChannelsLive,
  ChatSearchLive,
  ChatSavedLive,
  ChatSurfacesLive,
  ChatEventsLive,
  ChatWriteLive,
  RealtimeLive,
  ChatWebhooksLive,
  WebhooksLive
);

const ApiLive = Layer.mergeAll(
  HttpApiBuilder.api(AvazalApi).pipe(
    Layer.provide(GroupsLive),
    Layer.provide(AuthenticationLive),
    Layer.provide(MembershipLive)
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
