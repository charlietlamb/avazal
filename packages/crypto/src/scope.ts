import { Schema } from "effect";

export const KeyScope = Schema.String.pipe(
  Schema.pattern(/^(chat|mail|org):[^:\s]+$/),
  Schema.brand("KeyScope")
);
export type KeyScope = typeof KeyScope.Type;

const toScope = Schema.decodeSync(KeyScope);

export const chatScope = (workspaceId: string): KeyScope =>
  toScope(`chat:${workspaceId}`);

export const mailScope = (accountId: string): KeyScope =>
  toScope(`mail:${accountId}`);

export const orgScope = (organizationId: string): KeyScope =>
  toScope(`org:${organizationId}`);

export const parseKeyScope = Schema.decodeUnknownSync(KeyScope);
