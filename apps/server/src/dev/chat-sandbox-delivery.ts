import { ChatChange } from "@avazal/chat/domain/changes";
import { InvalidSignature } from "@avazal/chat/domain/errors";
import type { IngestRequest } from "@avazal/chat/ports/chat-provider-types";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Schema } from "effect";

const SandboxDelivery = Schema.parseJson(
  Schema.Struct({
    deliveryId: Schema.String,
    workspaceExternalId: ExternalId,
    changes: Schema.Array(ChatChange),
  })
);

export type SandboxDelivery = typeof SandboxDelivery.Type;

export const encodeSandboxDelivery = Schema.encode(SandboxDelivery);

export const decodeSandboxDelivery = (request: IngestRequest) =>
  Schema.decodeUnknown(SandboxDelivery)(request.rawBody).pipe(
    Effect.map((delivery) => ({ ...delivery, followUps: [] })),
    Effect.mapError(() => new InvalidSignature())
  );
