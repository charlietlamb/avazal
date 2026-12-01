import { AmbientEffects } from "@avazal/ambient/services/ambient-effects";
import { AttachmentStore } from "@avazal/mail/services/attachments/attachment-store";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  type Member,
  MemberId,
  OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import { AgentAuthentication } from "@avazal/schema/public/agent-authentication";
import { PublicCommentsApi } from "@avazal/schema/public/comments";
import { PublicConversationsApi } from "@avazal/schema/public/conversations";
import { PublicMessagesApi } from "@avazal/schema/public/messages";
import { PublicPeopleApi } from "@avazal/schema/public/people";
import { PublicReactionsApi } from "@avazal/schema/public/reactions";
import { PublicSearchApi } from "@avazal/schema/public/search";
import { PublicTasksApi } from "@avazal/schema/public/tasks";
import {
  HttpApi,
  HttpApiBuilder,
  HttpServer,
  HttpServerRequest,
  type HttpServerResponse,
} from "@effect/platform";
import { Effect, Layer } from "effect";
import { PublicCommentsLive } from "../../src/public/handlers/comments";
import { PublicConversationsLive } from "../../src/public/handlers/conversations";
import { PublicMessagesLive } from "../../src/public/handlers/messages";
import { PublicPeopleLive } from "../../src/public/handlers/people";
import { PublicReactionsLive } from "../../src/public/handlers/reactions";
import { PublicSearchLive } from "../../src/public/handlers/search";
import { PublicTasksLive } from "../../src/public/handlers/tasks";
import { internalApiLayer } from "../../src/public/internal-api";

class ChatApi extends HttpApi.make("avazal")
  .add(PublicTasksApi)
  .add(PublicCommentsApi)
  .add(PublicReactionsApi)
  .add(PublicConversationsApi)
  .add(PublicMessagesApi)
  .add(PublicPeopleApi)
  .add(PublicSearchApi) {}

export const CONVERSATION = ConversationId.make("chcv_general");
export const MESSAGE = ExternalId.make("1720000000.000100");

export const person: Member = {
  _tag: "Member",
  userId: UserId.make("user_1"),
  organizationId: OrganizationId.make("org_1"),
  memberId: MemberId.make("member_1"),
  role: "owner",
};

export interface Seen {
  readonly body: unknown;
  readonly method: string;
  readonly url: string;
}

export type Answer = (seen: Seen) => HttpServerResponse.HttpServerResponse;

const chatApi = (
  dashboard: Parameters<typeof internalApiLayer>[0],
  member: Member
) =>
  HttpApiBuilder.toWebHandler(
    Layer.mergeAll(
      HttpApiBuilder.api(ChatApi).pipe(
        Layer.provide([
          PublicTasksLive,
          PublicCommentsLive,
          PublicReactionsLive,
          PublicConversationsLive,
          PublicMessagesLive,
          PublicPeopleLive,
          PublicSearchLive,
        ]),
        Layer.provide(
          Layer.succeed(AgentAuthentication, Effect.succeed(member))
        ),
        Layer.provide(internalApiLayer(dashboard)),
        Layer.provide(Layer.mock(AmbientEffects, {})),
        Layer.provide(Layer.mock(AttachmentStore, {}))
      ),
      HttpServer.layerContext
    )
  );

export const callAs = async (
  answer: Answer,
  tool: string,
  input: Readonly<Record<string, unknown>>,
  member: Member = person
) => {
  const seen: Seen[] = [];
  const dashboard = Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const body = yield* request.json.pipe(Effect.orElseSucceed(() => null));
    const call = { method: request.method, url: request.url, body };
    seen.push(call);
    return answer(call);
  });
  const { handler, dispose } = chatApi(dashboard, member);
  const response = await handler(
    new Request(`http://avazal.test/v1/${tool.replace("_", ".")}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    })
  );
  const result = { status: response.status, body: await response.text() };
  await dispose();
  return { result, seen };
};

export const writes = (seen: readonly Seen[]) =>
  seen.filter(({ method }) => method !== "GET");
