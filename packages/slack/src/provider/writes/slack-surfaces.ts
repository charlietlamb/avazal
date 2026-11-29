import type { ChatWriteError } from "@avazal/chat/domain/errors";
import { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { ViewId } from "@avazal/schema/slack/ids";
import { type LinksShared, Unfurls } from "@avazal/schema/slack/links";
import { BotMessage, type BotTarget } from "@avazal/schema/slack/messages";
import { HomeView, ModalView } from "@avazal/schema/slack/views";
import { Effect, Option, type Redacted, Schema } from "effect";
import { connectionOf } from "../../mapping/team";
import {
  ConversationOpen,
  Empty,
  PostedRef,
  ViewResult,
} from "../../schemas/responses";
import type { SlackMethod } from "../../transport/tiers";
import { type Caller, type Params, SlackWire } from "../../transport/wire";
import { mapWriteError } from "../../transport/write-errors";

export interface BotCredentials {
  readonly grant: { readonly providerAccountId: string };
  readonly token: Redacted.Redacted;
}

export type WorkspaceBot = (
  workspaceId: ChatWorkspaceId
) => Effect.Effect<BotCredentials, ChatWriteError>;

const callerOf = ({ grant, token }: BotCredentials): Caller => ({
  token,
  teamId: Option.getOrNull(
    Option.map(
      connectionOf(grant.providerAccountId),
      (connection) => connection.workspaceExternalId
    )
  ),
});

const json =
  <A, I>(schema: Schema.Schema<A, I>) =>
  (value: A) =>
    Schema.encode(Schema.parseJson(schema))(value).pipe(Effect.orDie);

const homeJson = json(HomeView);
const modalJson = json(ModalView);
const unfurlsJson = json(Unfurls);
const blocksJson = json(BotMessage.fields.blocks);

const unfurlTarget = (shared: LinksShared): Params =>
  shared.unfurlId !== undefined && shared.source !== undefined
    ? { unfurl_id: shared.unfurlId, source: shared.source }
    : { channel: shared.channel, ts: shared.messageTs };

type BotCall = <A, I>(
  workspaceId: ChatWorkspaceId,
  method: SlackMethod,
  params: Params,
  schema: Schema.Schema<A, I>
) => Effect.Effect<A, ChatWriteError>;

const makeBotCall = (workspaceBot: WorkspaceBot) =>
  Effect.map(
    SlackWire,
    (wire): BotCall =>
      (workspaceId, method, params, schema) =>
        Effect.flatMap(
          Effect.map(workspaceBot(workspaceId), callerOf),
          (caller) =>
            wire
              .call(method, params, schema, caller)
              .pipe(Effect.mapError(mapWriteError))
        )
  );

const openDm = (call: BotCall) => (to: BotTarget) =>
  Effect.map(
    call(
      to.workspaceId,
      "conversations.open",
      { users: to.userExternalId, return_im: true },
      ConversationOpen
    ),
    (dm) => ExternalId.make(dm.channel.id)
  );

export const makeBotDms = (workspaceBot: WorkspaceBot) =>
  Effect.map(makeBotCall(workspaceBot), openDm);

export const makeSlackSurfaces = (workspaceBot: WorkspaceBot) =>
  Effect.map(makeBotCall(workspaceBot), (call) => {
    const messageParams = (message: BotMessage) =>
      Effect.map(blocksJson(message.blocks), (blocks) => ({
        text: message.text,
        blocks,
      }));

    return SlackSurfaces.of({
      publishHome: Effect.fn("SlackSurfaces.publishHome")(function* (to, view) {
        yield* call(
          to.workspaceId,
          "views.publish",
          { user_id: to.userExternalId, view: yield* homeJson(view) },
          Empty
        );
      }),
      openModal: Effect.fn("SlackSurfaces.openModal")(
        function* (workspaceId, triggerId, view) {
          const opened = yield* call(
            workspaceId,
            "views.open",
            { trigger_id: triggerId, view: yield* modalJson(view) },
            ViewResult
          );
          return ViewId.make(opened.view.id);
        }
      ),
      updateModal: Effect.fn("SlackSurfaces.updateModal")(
        function* (workspaceId, viewId, view) {
          yield* call(
            workspaceId,
            "views.update",
            { view_id: viewId, view: yield* modalJson(view) },
            ViewResult
          );
        }
      ),
      postBlocks: Effect.fn("SlackSurfaces.postBlocks")(
        function* (to, message) {
          const channel = yield* openDm(call)(to);
          const posted = yield* call(
            to.workspaceId,
            "chat.postMessage",
            { channel, ...(yield* messageParams(message)) },
            PostedRef
          );
          return {
            workspaceId: to.workspaceId,
            channel: ExternalId.make(posted.channel),
            ts: ExternalId.make(posted.ts),
          };
        }
      ),
      updateBlocks: Effect.fn("SlackSurfaces.updateBlocks")(
        function* (ref, message) {
          yield* call(
            ref.workspaceId,
            "chat.update",
            {
              channel: ref.channel,
              ts: ref.ts,
              ...(yield* messageParams(message)),
            },
            PostedRef
          );
        }
      ),
      unfurl: Effect.fn("SlackSurfaces.unfurl")(
        function* (workspaceId, shared, unfurls) {
          yield* call(
            workspaceId,
            "chat.unfurl",
            { ...unfurlTarget(shared), unfurls: yield* unfurlsJson(unfurls) },
            Empty
          );
        }
      ),
    });
  });
