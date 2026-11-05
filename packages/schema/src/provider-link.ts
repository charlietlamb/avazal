import { Schema } from "effect";

export const ProviderLink = Schema.Struct({
  appUrl: Schema.String,
  webUrl: Schema.String,
});
export type ProviderLink = typeof ProviderLink.Type;

export type ProviderTarget =
  | { readonly _tag: "Workspace" }
  | { readonly _tag: "Conversation"; readonly conversationId: string }
  | {
      readonly _tag: "Message";
      readonly conversationId: string;
      readonly messageId: string;
      readonly threadId: string | null;
    }
  | { readonly _tag: "Canvas"; readonly fileId: string }
  | { readonly _tag: "List"; readonly fileId: string };
