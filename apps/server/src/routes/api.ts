import { AvazalApi } from "@avazal/schema/avazal-api";
import {
  HttpApiBuilder,
  HttpApp,
  HttpMiddleware,
  type HttpRouter,
  HttpServer,
  HttpServerRequest,
} from "@effect/platform";
import { Cause, Effect, Layer } from "effect";
import { AuthenticationLive } from "./mail/authentication";
import {
  createCompose,
  getCompose,
  listCompose,
  removeCompose,
  saveCompose,
  sendCompose,
} from "./mail/compose";
import {
  aiSettings,
  discardDraft,
  editDraft,
  keepDraft,
  requestDraft,
  sendReply,
  updateAiSettings,
} from "./mail/drafts";
import { listEvents, streamEvents } from "./mail/events";
import {
  applyThreadLabel,
  createLabel,
  listLabels,
  previewLabel,
  removeLabel,
  updateLabel,
} from "./mail/labels";
import {
  archiveThread,
  getThread,
  listThreads,
  setSenderOverride,
} from "./mail/threads";
import { listMailboxes, listSenders } from "./settings/mail";
import { organizationSettings, setAutoJoin } from "./settings/organization";
import { gmailPush } from "./webhooks/gmail";

const InboxLive = HttpApiBuilder.group(AvazalApi, "inbox", (handlers) =>
  handlers
    .handle("threads", listThreads)
    .handle("thread", getThread)
    .handle("archive", archiveThread)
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

const DraftsLive = HttpApiBuilder.group(AvazalApi, "drafts", (handlers) =>
  handlers
    .handle("request", requestDraft)
    .handle("edit", editDraft)
    .handle("discard", discardDraft)
    .handle("keep", keepDraft)
    .handle("reply", sendReply)
    .handle("settings", aiSettings)
    .handle("updateSettings", updateAiSettings)
);

const ComposeLive = HttpApiBuilder.group(AvazalApi, "compose", (handlers) =>
  handlers
    .handle("list", listCompose)
    .handle("create", createCompose)
    .handle("get", getCompose)
    .handle("save", saveCompose)
    .handle("remove", removeCompose)
    .handle("send", sendCompose)
);

const MailEventsLive = HttpApiBuilder.group(
  AvazalApi,
  "mailEvents",
  (handlers) =>
    handlers.handle("stream", streamEvents).handle("list", listEvents)
);

const MailSettingsLive = HttpApiBuilder.group(
  AvazalApi,
  "mailSettings",
  (handlers) =>
    handlers.handle("mailboxes", listMailboxes).handle("senders", listSenders)
);

const OrganizationLive = HttpApiBuilder.group(
  AvazalApi,
  "organization",
  (handlers) =>
    handlers
      .handle("settings", organizationSettings)
      .handle("autoJoin", setAutoJoin)
);

const WebhooksLive = HttpApiBuilder.group(AvazalApi, "webhooks", (handlers) =>
  handlers.handle("gmail", gmailPush)
);

const ApiLive = Layer.mergeAll(
  HttpApiBuilder.api(AvazalApi).pipe(
    Layer.provide(
      Layer.mergeAll(
        InboxLive,
        LabelsLive,
        DraftsLive,
        ComposeLive,
        MailEventsLive,
        MailSettingsLive,
        OrganizationLive,
        WebhooksLive
      )
    ),
    Layer.provide(AuthenticationLive)
  ),
  HttpServer.layerContext,
  HttpApiBuilder.Router.Live,
  HttpApiBuilder.Middleware.layer
);

const logFailures = HttpMiddleware.make((app) =>
  Effect.tapErrorCause(app, (cause) =>
    Cause.isInterruptedOnly(cause)
      ? Effect.void
      : Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
          Effect.logError("http request failed", cause).pipe(
            Effect.annotateLogs({
              method: request.method,
              url: request.url,
            })
          )
        )
  )
);

export const makeApiHandler = Effect.gen(function* () {
  const context = yield* Layer.build(ApiLive);
  return yield* Effect.gen(function* () {
    const app = yield* HttpApiBuilder.httpApp;
    const runtime =
      yield* Effect.runtime<HttpRouter.HttpRouter.DefaultServices>();
    return HttpApp.toWebHandlerRuntime(runtime)(app, logFailures);
  }).pipe(Effect.provide(context));
});

export type ApiHandler = Effect.Effect.Success<typeof makeApiHandler>;
