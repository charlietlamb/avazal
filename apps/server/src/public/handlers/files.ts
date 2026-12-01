import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Layer } from "effect";
import { WorkspaceFeaturesLive } from "../../workspace-features/workspace-features";
import { getChatFile, listChatFiles } from "../files/chat";
import { makeMailFiles } from "../files/mail";
import { targetOf } from "../target";

export const PublicFilesLive = HttpApiBuilder.group(
  PublicApi,
  "files",
  (handlers) =>
    Effect.gen(function* () {
      const mail = yield* makeMailFiles;
      return handlers
        .handle("list", ({ payload }) => listChatFiles(payload))
        .handle("get", ({ payload: { id } }) =>
          Effect.flatMap(targetOf(id), (target) =>
            target._tag === "ChatFile" ? getChatFile(id) : mail.get(id)
          )
        )
        .handle("create", ({ payload }) => mail.create(payload))
        .handle("delete", ({ payload: { id } }) => mail.delete(id));
    })
).pipe(Layer.provide(WorkspaceFeaturesLive));
