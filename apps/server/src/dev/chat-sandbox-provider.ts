import { InvalidSignature, Rejected } from "@avazal/chat/domain/errors";
import type { ChatProviderShape } from "@avazal/chat/ports/chat-provider";
import { serverClock } from "@avazal/contracts/time/format-date";
import { plain } from "@avazal/fixtures/chat-board-builders";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Transient } from "@avazal/schema/providers/errors";
import { importedHistory } from "@avazal/slack/mapping/history/imported-history";
import { resolveAppAction } from "@avazal/slack/mapping/messages/app-actions";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { Clock, Effect, Option, Ref } from "effect";
import { decodeSandboxDelivery } from "./chat-sandbox-delivery";
import {
  type SandboxState,
  sandboxMessage,
  sandboxNow,
} from "./chat-sandbox-message";
import { makeSandboxSession } from "./chat-sandbox-session";
import { makeSandboxSurfaces } from "./chat-sandbox-surfaces";

const SANDBOX_SELF = ExternalId.make("U0SANDBOX");

export const makeChatSandboxProvider = Effect.gen(function* () {
  const state = yield* Ref.make<SandboxState>({
    files: new Map(),
    lastMicros: 0,
    scheduled: [],
  });
  const surfaces = yield* makeSandboxSurfaces;
  const nextMicros = Effect.flatMap(Clock.currentTimeMillis, (millis) =>
    Ref.modify(state, (current) => {
      const micros = Math.max(millis * 1000, current.lastMicros + 1);
      return [micros, { ...current, lastMicros: micros }];
    })
  );

  const session = makeSandboxSession({ state, surfaces, nextMicros });

  const provider: ChatProviderShape = {
    provider: "sandbox",
    historyThrottled: false,
    importedHistory,
    tokenless: true,
    connectionOf: () => Option.none(),
    verify: () => Effect.fail(new InvalidSignature()),
    decode: (request) =>
      decodeSandboxDelivery(request.rawBody).pipe(
        Effect.map((delivery) => ({
          ...delivery,
          appEvents: [],
          followUps: [],
        })),
        Effect.mapError(() => new InvalidSignature())
      ),
    describeWorkspace: () =>
      Effect.fail(new Transient({ reason: "the sandbox has no workspace" })),
    revoke: () => Effect.void,
    session: (_token, self) => session(self ?? SANDBOX_SELF),
    linkOut: (workspaceExternalId) => ({
      appUrl: `https://sandbox.avazal.local/${workspaceExternalId}`,
      webUrl: `https://sandbox.avazal.local/${workspaceExternalId}`,
    }),
    act: (request) =>
      Effect.gen(function* () {
        const stamp = serverClock(yield* sandboxNow);
        const resolved = resolveAppAction(request.payload, {
          actionId: request.actionId,
          actorMemberId: request.actorMemberId,
          blockId: request.blockId,
          stamp,
          value: request.value,
        });
        if (resolved._tag === "Unsupported") {
          return yield* new Rejected({ reason: resolved.reason });
        }
        return [
          {
            _tag: "MessageUpserted",
            conversationId: request.conversationId,
            message: sandboxMessage(
              request.messageId,
              request.actorMemberId,
              plain(resolved.text),
              {
                attachments: [
                  {
                    _tag: "ProviderBlocks",
                    provider: SLACK_PROVIDER_ID,
                    payload: resolved.blocks,
                  },
                ],
              }
            ),
          },
        ];
      }),
  };
  return provider;
});
