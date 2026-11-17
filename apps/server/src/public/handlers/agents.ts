import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { CurrentMember } from "@avazal/schema/principal";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Layer } from "effect";
import { AgentDirectory, AgentDirectoryLive } from "../agent-directory";
import { delegate } from "../delegate";
import { openPage } from "../page";

export const PublicAgentsLive = HttpApiBuilder.group(
  PublicApi,
  "agents",
  (handlers) =>
    Effect.gen(function* () {
      const directory = yield* AgentDirectory;
      return handlers
        .handle("list", ({ payload }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const pager = yield* openPage("agents.list", payload);
            const agents = yield* directory.list(
              member,
              payload.conversationId
            );
            return pager.slice(agents, {
              key: (agent) => [agent.handle, agent.id],
              order: ["asc", "asc"],
            });
          })
        )
        .handle("send", ({ payload }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const target = yield* directory.get(
              member,
              payload.conversationId,
              payload.identityId
            );
            return yield* delegate((api) =>
              api.chatWrite.send({
                path: { conversationId: payload.conversationId },
                payload: {
                  content: plainRichText(`@${target.handle} ${payload.text}`),
                  threadRootId: payload.threadRootId,
                  broadcast: false,
                  fileIds: [],
                },
              })
            );
          })
        );
    })
).pipe(Layer.provide(AgentDirectoryLive));
