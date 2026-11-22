import { ChatChange } from "@avazal/chat/domain/changes";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";

const SandboxDelivery = Schema.parseJson(
  Schema.Struct({
    deliveryId: Schema.String,
    workspaceExternalId: ExternalId,
    changes: Schema.Array(ChatChange),
  })
);

export const encodeSandboxDelivery = Schema.encode(SandboxDelivery);
export const decodeSandboxDelivery = Schema.decodeUnknown(SandboxDelivery);
